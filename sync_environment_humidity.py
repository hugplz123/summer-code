"""Sync hourly site and container environment readings from MySQL."""
import argparse
import datetime as dt
import json
import re
from collections import defaultdict
from pathlib import Path

try:
    import tomli
except ImportError:  # pragma: no cover - handled by the runtime requirement
    tomli = None

try:
    import pymysql
except ImportError:  # pragma: no cover - handled by the runtime requirement
    pymysql = None


SCHEMA_VERSION = "1.0"
TABLE = "container_temperature_humidity_hourly"
DEFAULT_CONFIG_PATH = Path("../功耗数据更新/config.toml")
DEFAULT_OUTPUT_PATH = Path("dashboard") / "data" / "environment_humidity.json"
WAREHOUSE_NUMBER = re.compile(r"^C?0*(\d+)$", re.IGNORECASE)
BLOSSOM02_WAREHOUSE_NUMBER = re.compile(r"^B2C0*(\d+)$", re.IGNORECASE)
CANONICAL_SITES = {
    "nimrod01": "Nimrod01",
    "nimrod02": "Nimrod02",
    "whiteoak01": "WhiteOak01",
    "may01": "May01",
    "blossom01": "Blossom01",
    "blossom02": "Blossom02",
}


def parse_date(value):
    return dt.datetime.strptime(str(value), "%Y%m%d").date()


def recent_dates(end_date, days):
    return [
        end_date - dt.timedelta(days=offset)
        for offset in range(days - 1, -1, -1)
    ]


def load_config(path):
    if tomli is None:
        raise RuntimeError("tomli is required to read the database config")
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(f"Database config not found: {path}")
    config = tomli.loads(path.read_text(encoding="utf-8"))
    section = config.get("aux_db") or {}
    required = ("host", "user", "password")
    missing = [key for key in required if not section.get(key)]
    if missing:
        raise ValueError(
            f"Missing aux_db settings in {path}: {', '.join(missing)}"
        )
    return section


def canonical_site(value):
    text = str(value or "").strip()
    if not text:
        raise ValueError(f"{TABLE}.site_name is empty")
    return CANONICAL_SITES.get(re.sub(r"[\s_-]+", "", text).casefold(), text)


def normalize_warehouse(value):
    text = str(value or "").strip()
    match = WAREHOUSE_NUMBER.fullmatch(text)
    if match:
        return f"C{int(match.group(1)):02d}"
    match = BLOSSOM02_WAREHOUSE_NUMBER.fullmatch(text)
    if match:
        return f"B2C{int(match.group(1)):02d}"
    raise ValueError(
        f"Unsupported {TABLE}.container_no: {value!r}"
    )


def utc_timestamp(value, field):
    if isinstance(value, dt.datetime):
        parsed = value
    else:
        parsed = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc)


def iso_utc(value):
    return value.isoformat(timespec="seconds")


def hour_integer(value):
    return int(value.strftime("%Y%m%d%H"))


def nearest_hour(value, target):
    return min(
        (target - dt.timedelta(hours=1), target, target + dt.timedelta(hours=1)),
        key=lambda candidate: (
            abs((value - candidate).total_seconds()),
            -candidate.timestamp(),
        ),
    )


def fetch_rows(config, start, end_exclusive):
    if pymysql is None:
        raise RuntimeError("PyMySQL is required to sync environment readings")
    connection = pymysql.connect(
        host=config["host"],
        port=int(config.get("port") or 3306),
        user=config["user"],
        password=config["password"],
        database=config.get("database") or None,
        charset="utf8mb4",
        init_command="SET time_zone = '+00:00'",
        read_timeout=90,
        write_timeout=90,
    )
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    site_name,
                    weather_data_time_utc,
                    site_temperature_c,
                    site_humidity_percent,
                    sampled_at_utc,
                    container_no,
                    container_temperature_c,
                    container_humidity_percent
                FROM {table}
                WHERE (weather_data_time_utc >= %s
                       AND weather_data_time_utc < %s)
                   OR (sampled_at_utc >= %s
                       AND sampled_at_utc < %s)
                """.format(table=TABLE),
                (start, end_exclusive, start, end_exclusive),
            )
            return cursor.fetchall()
    finally:
        connection.close()


def deduplicate(raw_rows):
    site_by_time = {}
    container_by_time = {}
    invalid_rows = 0
    for raw in raw_rows:
        accepted = False
        try:
            site = canonical_site(raw[0])
        except (IndexError, TypeError, ValueError):
            site = None

        if site:
            try:
                weather_at = utc_timestamp(raw[1], "weather_data_time_utc")
                site_temperature = finite_number(raw[2])
                site_humidity = finite_number(raw[3])
                site_key = (site, weather_at)
                site_by_time.setdefault(site_key, {
                    "site": site,
                    "sampled_at": weather_at,
                    "temperature_c": site_temperature,
                    "humidity_percent": site_humidity,
                })
                accepted = True
            except (IndexError, TypeError, ValueError):
                pass

        if site:
            try:
                sampled_at = utc_timestamp(raw[4], "sampled_at_utc")
                warehouse_name = normalize_warehouse(raw[5])
                container_temperature = finite_number(raw[6])
                container_humidity = finite_number(raw[7])
                container_key = (site, warehouse_name, sampled_at)
                container_by_time.setdefault(container_key, {
                    "site": site,
                    "warehouse_name": warehouse_name,
                    "sampled_at": sampled_at,
                    "temperature_c": container_temperature,
                    "humidity_percent": container_humidity,
                })
                accepted = True
            except (IndexError, TypeError, ValueError):
                pass

        if not accepted:
            invalid_rows += 1

        # Keep the row only when at least one source side is usable.
        if not accepted:
            continue

    return (
        list(site_by_time.values()),
        list(container_by_time.values()),
        invalid_rows,
    )


def finite_number(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number == number and abs(number) != float("inf") else None


def nearest_records(records, dates, container=False):
    target_hours = [
        dt.datetime.combine(date, dt.time.min, tzinfo=dt.timezone.utc)
        + dt.timedelta(hours=hour_index)
        for date in dates
        for hour_index in range(24)
    ]
    candidates = defaultdict(list)
    for record in records:
        target = min(
            target_hours,
            key=lambda item: (
                abs((record["sampled_at"] - item).total_seconds()),
                -item.timestamp(),
            ),
        )
        if container:
            key = (record["site"], record["warehouse_name"], target)
        else:
            key = (record["site"], target)
        candidates[key].append(record)

    selected = []
    for key, hour_candidates in candidates.items():
        target = key[-1]
        record = min(
            hour_candidates,
            key=lambda item: (
                abs((item["sampled_at"] - target).total_seconds()),
                -item["sampled_at"].timestamp(),
            ),
        )
        selected.append({
            **record,
            "hour": hour_integer(target),
            "sampled_at": iso_utc(record["sampled_at"]),
        })
    return selected


def nearest_environment_records(records, dates):
    return nearest_records(records, dates, container=False)


def nearest_container_records(records, dates):
    return nearest_records(records, dates, container=True)


def coverage(records, dates):
    by_site = defaultdict(list)
    for record in records:
        by_site[record["site"]].append(record)
    result = []
    for site, site_records in sorted(by_site.items()):
        containers = sorted({
            record.get("warehouse_name") for record in site_records
            if record.get("warehouse_name")
        })
        result.append({
            "site": site,
            "record_count": len(site_records),
            "hour_count": len({record["hour"] for record in site_records}),
            "warehouse_count": len(containers),
            "warehouses": containers,
            "first_hour": min(record["hour"] for record in site_records),
            "last_hour": max(record["hour"] for record in site_records),
            "available": True,
        })
    return {
        "start_date": dates[0].isoformat(),
        "end_date": dates[-1].isoformat(),
        "sites": result,
    }


def write_atomic(path, payload):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    temporary.replace(path)


def sync(end_date, days=7, config_path=DEFAULT_CONFIG_PATH,
         output_path=DEFAULT_OUTPUT_PATH):
    if days < 1:
        raise ValueError("days must be at least 1")
    dates = recent_dates(end_date, days)
    target_start = dt.datetime.combine(
        dates[0], dt.time.min, tzinfo=dt.timezone.utc
    )
    target_end = dt.datetime.combine(
        dates[-1] + dt.timedelta(days=1),
        dt.time.min,
        tzinfo=dt.timezone.utc,
    )
    query_start = target_start - dt.timedelta(hours=1)
    query_end = target_end + dt.timedelta(hours=1)
    config = load_config(config_path)
    raw_rows = fetch_rows(config, query_start, query_end)
    site_raw, container_raw, invalid_raw = deduplicate(raw_rows)
    site_records = nearest_environment_records(site_raw, dates)
    container_records = nearest_container_records(container_raw, dates)
    if not site_records and not container_records:
        raise ValueError(
            "No usable environment readings for "
            f"{dates[0].isoformat()} through {dates[-1].isoformat()} UTC"
        )
    payload = {
        "schema_version": SCHEMA_VERSION,
        "source": "mysql_container_temperature_humidity",
        "table": "data_warehouse.{0}".format(TABLE),
        "timezone": "UTC+0",
        "sampling": "nearest_utc_hour",
        "synced_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "date_range": {
            "start": dates[0].isoformat(),
            "end": dates[-1].isoformat(),
        },
        "raw_record_count": len(raw_rows),
        "site_record_count": len(site_records),
        "container_record_count": len(container_records),
        "invalid_record_count": invalid_raw,
        "coverage": {
            "site": coverage(site_records, dates),
            "container": coverage(container_records, dates),
        },
        "site_records": sorted(
            site_records,
            key=lambda record: (record["hour"], record["site"]),
        ),
        "container_records": sorted(
            container_records,
            key=lambda record: (
                record["hour"], record["site"], record["warehouse_name"]
            ),
        ),
    }
    write_atomic(output_path, payload)
    return payload


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--end",
        help="Inclusive UTC end date YYYYMMDD; defaults to yesterday UTC",
    )
    parser.add_argument("--days", type=int, default=7)
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="TOML containing the [aux_db] MySQL settings",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help="Static JSON consumed by build_dashboard.py",
    )
    args = parser.parse_args()
    end_date = (
        parse_date(args.end)
        if args.end
        else dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=1)
    )
    payload = sync(
        end_date,
        days=args.days,
        config_path=args.config,
        output_path=args.output,
    )
    print(
        "Synced {site} site hours and {container} container hours "
        "({raw} raw) to {path}".format(
            site=payload["site_record_count"],
            container=payload["container_record_count"],
            raw=payload["raw_record_count"],
            path=Path(args.output).resolve(),
        )
    )


if __name__ == "__main__":
    main()
