"""Aggregate hourly site meter power from Supabase into a Lark Base table."""
import argparse
import datetime as dt
import json
import random
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

import sync_lark_power
import sync_supabase_power


DEFAULT_PROFILE = "miner-dashboard"
DEFAULT_BASE_TOKEN = "OsCdbte6DavJPNsfOpDl4b32gMg"
DEFAULT_TABLE_ID = "tblN68gd15XsPPcJ"
DEFAULT_HOURS = 6
DEFAULT_ENV_PATH = sync_supabase_power.DEFAULT_ENV_PATH
DEFAULT_RETRIES = 6
DEFAULT_RETRY_BASE_DELAY = 2.0
DEFAULT_AUTH_RETRIES = 3
DEFAULT_AUTH_RETRY_BASE_DELAY = 30.0
DEFAULT_AUTH_RETRY_FACTOR = 4.0
DEFAULT_AUTH_RETRY_MAX_DELAY = 300.0
BATCH_LIMIT = 200
UTC = dt.timezone.utc

TIME_FIELD_ID = "fldKW8JRGv"
TIME_FIELD_NAME = "时间（UTC0）"
SITE_FIELD_ID = "fldcObjnol"
SITE_FIELD_NAME = "场地"
POWER_FIELD_ID = "fldfwMRnnu"
POWER_FIELD_NAME = "电表总功率kW"


def normalize_utc_hour(value):
    if isinstance(value, str):
        value = sync_supabase_power.parse_timestamp(value, "time")
    elif not isinstance(value, dt.datetime):
        raise TypeError("UTC hour value must be a datetime")
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).replace(
        minute=0,
        second=0,
        microsecond=0,
    )


def hour_window(now=None, hours=DEFAULT_HOURS):
    if hours < 1:
        raise ValueError("hours must be at least 1")
    end_hour = normalize_utc_hour(now or dt.datetime.now(UTC))
    start = end_hour - dt.timedelta(hours=hours - 1)
    end_exclusive = end_hour + dt.timedelta(hours=1)
    return start, end_exclusive


def utc_timestamp(value):
    return normalize_utc_hour(value).strftime("%Y-%m-%dT%H:00:00Z")


def truthy_flag(value):
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    if isinstance(value, (int, float, Decimal)):
        return value != 0
    return str(value).strip().casefold() in ("1", "true", "t", "yes", "y")


def decimal_or_none(value):
    if value is None or str(value).strip() == "":
        return None
    try:
        number = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None
    if not number.is_finite():
        return None
    return number


def fetch_meter_page(base_url, key, start, end_exclusive, offset):
    endpoint = f"{base_url}/rest/v1/{sync_supabase_power.TABLE}"
    query = urllib.parse.urlencode([
        (
            "select",
            "site_id,container_name,hour_bucket,recorded_at,"
            "total_active_power,has_error",
        ),
        ("hour_bucket", f"gte.{start.isoformat()}"),
        ("hour_bucket", f"lt.{end_exclusive.isoformat()}"),
        ("order", "hour_bucket.asc,recorded_at.asc"),
        ("limit", sync_supabase_power.PAGE_SIZE),
        ("offset", offset),
    ])
    request = urllib.request.Request(
        f"{endpoint}?{query}",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Accept": "application/json",
            "User-Agent": "warehouse-meter-lark-sync/1.0",
        },
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        payload = json.load(response)
    if not isinstance(payload, list):
        raise ValueError(
            "Unexpected Supabase response for "
            f"{sync_supabase_power.TABLE}: {type(payload).__name__}"
        )
    return payload


def fetch_meter_rows(base_url, key, start, end_exclusive):
    rows = []
    for page in range(sync_supabase_power.MAX_PAGES):
        batch = fetch_meter_page(
            base_url,
            key,
            start,
            end_exclusive,
            page * sync_supabase_power.PAGE_SIZE,
        )
        rows.extend(batch)
        if len(batch) < sync_supabase_power.PAGE_SIZE:
            return rows
    raise RuntimeError(
        "Supabase result exceeded "
        f"{sync_supabase_power.MAX_PAGES * sync_supabase_power.PAGE_SIZE} rows; "
        "narrow the hour window"
    )


def aggregate_meter_rows(raw_rows, start, end_exclusive):
    """Deduplicate warehouse samples per hour, then sum each site."""
    start = normalize_utc_hour(start)
    end_exclusive = normalize_utc_hour(end_exclusive)
    selected = {}
    closest_distance = {}
    stats = {
        "raw": len(raw_rows),
        "error_rows": 0,
        "invalid_power_rows": 0,
        "ignored_out_of_range": 0,
    }

    for raw in raw_rows:
        if truthy_flag(raw.get("has_error")):
            stats["error_rows"] += 1
            continue
        try:
            bucket = normalize_utc_hour(
                sync_supabase_power.parse_timestamp(
                    raw.get("hour_bucket"), "hour_bucket"
                )
            )
            recorded_at = sync_supabase_power.parse_timestamp(
                raw.get("recorded_at"), "recorded_at"
            )
        except (TypeError, ValueError) as exc:
            raise ValueError(
                f"Invalid power_meter_readings timestamp row: {raw!r}"
            ) from exc
        if not start <= bucket < end_exclusive:
            stats["ignored_out_of_range"] += 1
            continue

        power = decimal_or_none(raw.get("total_active_power"))
        if power is None or power < 0:
            stats["invalid_power_rows"] += 1
            continue

        try:
            site = sync_supabase_power.canonical_site(raw.get("site_id"))
            warehouse = sync_supabase_power.normalize_warehouse(
                raw.get("container_name")
            )
        except ValueError as exc:
            raise ValueError(
                f"Invalid power_meter_readings row: {raw!r}"
            ) from exc

        key = (site.casefold(), bucket, warehouse)
        distance = abs((recorded_at - bucket).total_seconds())
        previous = selected.get(key)
        previous_distance = closest_distance.get(key)
        same_distance_but_earlier = (
            previous is not None
            and distance == previous_distance
            and recorded_at < previous["recorded_at"]
        )
        if (
            previous is None
            or distance < previous_distance
            or same_distance_but_earlier
        ):
            selected[key] = {
                "site": site,
                "bucket": bucket,
                "warehouse": warehouse,
                "power": power,
                "recorded_at": recorded_at,
            }
            closest_distance[key] = distance

    totals = defaultdict(Decimal)
    for record in selected.values():
        totals[(record["bucket"], record["site"].casefold())] += record["power"]

    aggregated = []
    for (bucket, site_key), raw_total in totals.items():
        site = next(
            record["site"]
            for record in selected.values()
            if record["bucket"] == bucket
            and record["site"].casefold() == site_key
        )
        rounded = int(raw_total.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        aggregated.append({
            "timestamp": utc_timestamp(bucket),
            "bucket": bucket,
            "site": site,
            "power": rounded,
            "raw_total": raw_total,
        })
    aggregated.sort(
        key=lambda item: (item["bucket"], item["site"].casefold())
    )
    stats["deduplicated_rows"] = len(selected)
    stats["site_hour_rows"] = len(aggregated)
    return aggregated, stats


def lark_process_result(process):
    payload = (
        sync_lark_power.parse_json_payload(process.stdout)
        or sync_lark_power.parse_json_payload(process.stderr)
    )
    detail = "\n".join(
        value
        for value in (
            (process.stderr or "").strip(),
            (process.stdout or "").strip(),
        )
        if value
    )
    return payload, detail


def retry_delay(attempt, base_delay, max_delay=60.0):
    delay = min(max_delay, base_delay * (2 ** attempt))
    return delay * (1 + random.uniform(0, 0.2))


def fetch_target_records(
    command,
    profile,
    base_token,
    table_id,
    retries,
    retry_base_delay,
):
    records = []
    with tempfile.TemporaryDirectory(prefix="meter-lark-sync-") as temp_dir:
        offset = 0
        while True:
            output = Path(temp_dir) / f"records-{offset}.ndjson"
            manifest_path = output.with_suffix(".manifest.json")
            arguments = [
                *command,
                "--profile", profile,
                "base", "+record-list",
                "--base-token", base_token,
                "--table-id", table_id,
                "--limit", "2000",
                "--format", "ndjson",
                "--output", str(output),
                "--overwrite",
                "--as", "user",
            ]
            if offset:
                arguments.extend(["--offset", str(offset)])
            for field_id in (
                TIME_FIELD_ID,
                SITE_FIELD_ID,
                POWER_FIELD_ID,
            ):
                arguments.extend(["--field-id", field_id])

            for attempt in range(retries + 1):
                if output.exists():
                    output.unlink()
                if manifest_path.exists():
                    manifest_path.unlink()
                process = subprocess.run(
                    arguments,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    check=False,
                )
                payload, detail = lark_process_result(process)
                if process.returncode == 0 and output.exists():
                    break
                if attempt < retries and (
                    sync_lark_power.retryable_cli_failure(detail)
                    or sync_lark_power.retryable_lark_error(payload, detail)
                ):
                    delay = retry_delay(
                        attempt, retry_base_delay
                    )
                    print(
                        "Meter Lark table read failed; retrying in "
                        f"{delay:.1f}s ({attempt + 1}/{retries}).",
                        flush=True,
                    )
                    time.sleep(delay)
                    continue
                error = payload.get("error") or payload or detail[:2000]
                raise RuntimeError(
                    "Meter Lark table record-list failed with exit code "
                    f"{process.returncode}: {error}"
                )
            else:
                raise RuntimeError(
                    "Meter Lark table record-list exhausted its retry budget"
                )

            if not manifest_path.exists():
                raise RuntimeError(
                    "Meter Lark table record-list did not create its manifest"
                )
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            columns = manifest.get("columns") or {}
            name_to_id = {
                name: column.get("field_id")
                for name, column in columns.items()
                if isinstance(column, dict) and column.get("field_id")
            }
            with output.open(encoding="utf-8") as stream:
                for line in stream:
                    if not line.strip():
                        continue
                    record = json.loads(line)
                    records.append({
                        name_to_id.get(name, name): value
                        for name, value in record.items()
                    })
            if not manifest.get("has_more"):
                return records
            next_offset = manifest.get("next_offset")
            if not isinstance(next_offset, int) or next_offset <= offset:
                raise RuntimeError(
                    "Meter Lark table pagination stopped without a usable "
                    "next_offset"
                )
            offset = next_offset


def field_value(fields, field_id, field_name):
    if field_id in fields:
        return fields.get(field_id)
    return fields.get(field_name)


def cell_is_empty(value):
    if value is None:
        return True
    if isinstance(value, str):
        return not value.strip()
    if isinstance(value, (list, tuple)):
        return all(cell_is_empty(item) for item in value)
    if isinstance(value, dict):
        return all(cell_is_empty(item) for item in value.values())
    return False


def parse_cell_datetime(value):
    if cell_is_empty(value):
        return None
    if isinstance(value, (list, tuple)):
        if len(value) != 1:
            raise ValueError(f"Unsupported Lark datetime cell: {value!r}")
        return parse_cell_datetime(value[0])
    if isinstance(value, dict):
        for key in ("timestamp", "value", "text", "name"):
            if key in value and not cell_is_empty(value[key]):
                return parse_cell_datetime(value[key])
        raise ValueError(f"Unsupported Lark datetime cell: {value!r}")

    if isinstance(value, bool):
        raise ValueError(f"Unsupported Lark datetime cell: {value!r}")
    if isinstance(value, (int, float, Decimal)):
        numeric = Decimal(str(value))
        if abs(numeric) >= Decimal("100000000000"):
            numeric /= Decimal("1000")
        return normalize_utc_hour(
            dt.datetime.fromtimestamp(float(numeric), tz=UTC)
        )

    text = str(value).strip()
    numeric = decimal_or_none(text)
    if numeric is not None and text.replace(".", "", 1).isdigit():
        return parse_cell_datetime(numeric)

    normalized = text
    if normalized.endswith((" UTC", "utc")):
        normalized = normalized[:-3].rstrip() + " +0000"
    elif normalized.endswith(("Z", "z")):
        normalized = normalized[:-1] + "+00:00"
    try:
        parsed = dt.datetime.fromisoformat(normalized)
    except ValueError:
        parsed = None
        for pattern in (
            "%Y/%m/%d %H:%M:%S %z",
            "%Y/%m/%d %H:%M %z",
            "%Y-%m-%d %H:%M:%S %z",
            "%Y-%m-%d %H:%M %z",
            "%Y/%m/%d %H:%M:%S",
            "%Y/%m/%d %H:%M",
            "%Y-%m-%d %H:%M:%S",
            "%Y-%m-%d %H:%M",
        ):
            try:
                parsed = dt.datetime.strptime(normalized, pattern)
                break
            except ValueError:
                continue
    if parsed is None:
        raise ValueError(f"Unsupported Lark datetime value: {value!r}")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return normalize_utc_hour(parsed.astimezone(UTC))


def target_existing_records(items):
    existing = {}
    placeholders = []
    for item in items:
        fields = item.get("fields")
        if not isinstance(fields, dict):
            fields = item
        record_id = item.get("record_id") or item.get("id")
        if not record_id:
            raise ValueError(f"Lark record is missing record_id: {item!r}")

        time_value = field_value(fields, TIME_FIELD_ID, TIME_FIELD_NAME)
        site_value = field_value(fields, SITE_FIELD_ID, SITE_FIELD_NAME)
        power_value = field_value(fields, POWER_FIELD_ID, POWER_FIELD_NAME)
        if all(cell_is_empty(value) for value in (
            time_value,
            site_value,
            power_value,
        )):
            placeholders.append(record_id)
            continue

        time_value = field_value(fields, TIME_FIELD_ID, TIME_FIELD_NAME)
        site_value = field_value(fields, SITE_FIELD_ID, SITE_FIELD_NAME)
        power_value = field_value(fields, POWER_FIELD_ID, POWER_FIELD_NAME)
        if cell_is_empty(time_value) or cell_is_empty(site_value):
            raise ValueError(
                f"Lark record {record_id} has an incomplete time/site key"
            )

        bucket = parse_cell_datetime(time_value)
        site = sync_lark_power.field_text(site_value)
        if not site:
            raise ValueError(
                f"Lark record {record_id} has an empty site value"
            )
        power = decimal_or_none(power_value)
        key = (utc_timestamp(bucket), site.casefold())
        if key in existing:
            raise ValueError(
                "Duplicate Lark meter row for "
                f"{key[0]} / {site}: "
                f"{existing[key]['record_id']} and {record_id}"
            )
        existing[key] = {
            "record_id": record_id,
            "site": site,
            "power": power,
        }
    return existing, placeholders


def build_write_plan(existing, rows):
    creates = []
    updates = {}
    unchanged = 0
    for row in rows:
        key = (row["timestamp"], row["site"].casefold())
        fields = {
            TIME_FIELD_ID: row["timestamp"],
            SITE_FIELD_ID: [row["site"]],
            POWER_FIELD_ID: row["power"],
        }
        current = existing.get(key)
        if current is None:
            creates.append(fields)
        elif current["power"] == Decimal(row["power"]):
            unchanged += 1
        else:
            updates[current["record_id"]] = fields
    return creates, updates, unchanged


def run_lark_batch_write(
    command,
    profile,
    base_token,
    table_id,
    shortcut,
    payload,
    retries,
    retry_base_delay,
    dry_run=False,
):
    arguments = [
        *command,
        "--profile", profile,
        "base", shortcut,
        "--base-token", base_token,
        "--table-id", table_id,
        "--json",
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        "--as", "user",
    ]
    if dry_run:
        arguments.append("--dry-run")
    for attempt in range(retries + 1):
        process = subprocess.run(
            arguments,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
        parsed, detail = lark_process_result(process)
        if process.returncode == 0:
            return parsed
        if attempt < retries and (
            sync_lark_power.retryable_cli_failure(detail)
            or sync_lark_power.retryable_lark_error(parsed, detail)
        ):
            delay = retry_delay(attempt, retry_base_delay)
            print(
                f"Meter Lark {shortcut} failed; retrying in "
                f"{delay:.1f}s ({attempt + 1}/{retries}).",
                flush=True,
            )
            time.sleep(delay)
            continue
        error = parsed.get("error") or parsed or detail[:2000]
        raise RuntimeError(
            f"Meter Lark {shortcut} failed with exit code "
            f"{process.returncode}: {error}"
        )
    raise RuntimeError(
        f"Meter Lark {shortcut} exhausted its retry budget"
    )


def chunked(items, size=BATCH_LIMIT):
    for index in range(0, len(items), size):
        yield items[index:index + size]


def write_plan(
    command,
    profile,
    base_token,
    table_id,
    creates,
    updates,
    retries,
    retry_base_delay,
    dry_run=False,
):
    for batch in chunked(creates):
        run_lark_batch_write(
            command,
            profile,
            base_token,
            table_id,
            "+record-batch-create",
            {"create_records": batch},
            retries,
            retry_base_delay,
            dry_run=dry_run,
        )
    update_items = list(updates.items())
    for batch in chunked(update_items):
        run_lark_batch_write(
            command,
            profile,
            base_token,
            table_id,
            "+record-batch-update",
            {"update_records": dict(batch)},
            retries,
            retry_base_delay,
            dry_run=dry_run,
        )


def sync(args):
    start, end_exclusive = hour_window(args.now, args.hours)
    base_url, key = sync_supabase_power.load_env(args.env)
    raw_rows = fetch_meter_rows(base_url, key, start, end_exclusive)
    rows, stats = aggregate_meter_rows(
        raw_rows, start, end_exclusive
    )
    if not rows:
        raise ValueError(
            "Supabase returned no usable meter power rows for "
            f"{start.isoformat()} through {end_exclusive.isoformat()} UTC"
        )

    command = sync_lark_power.find_lark_command(args.lark_cli)
    sync_lark_power.ensure_user_auth(
        command,
        args.profile,
        args.auth_retries,
        args.auth_retry_base_delay,
        args.auth_retry_factor,
        args.auth_retry_max_delay,
    )
    target_items = fetch_target_records(
        command,
        args.profile,
        args.base_token,
        args.table_id,
        args.retries,
        args.retry_base_delay,
    )
    existing, placeholders = target_existing_records(target_items)
    creates, updates, unchanged = build_write_plan(existing, rows)
    if not args.dry_run:
        write_plan(
            command,
            args.profile,
            args.base_token,
            args.table_id,
            creates,
            updates,
            args.retries,
            args.retry_base_delay,
        )

    action = "Would write" if args.dry_run else "Synced"
    print(
        f"{action} {len(rows)} site-hour rows for "
        f"{utc_timestamp(start)} through {utc_timestamp(end_exclusive - dt.timedelta(hours=1))} UTC: "
        f"created={len(creates)}, updated={len(updates)}, "
        f"unchanged={unchanged}, placeholders_preserved={len(placeholders)}, "
        f"raw={stats['raw']}, errors_excluded={stats['error_rows']}, "
        f"invalid_power_excluded={stats['invalid_power_rows']}, "
        f"deduplicated={stats['deduplicated_rows']}."
    )
    if args.verbose:
        for row in rows:
            print(
                f"{row['timestamp']} UTC "
                f"{row['site']} {row['power']}"
            )
    return {
        "rows": rows,
        "stats": stats,
        "created": len(creates),
        "updated": len(updates),
        "unchanged": unchanged,
        "placeholders": placeholders,
    }


def build_parser():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", default=DEFAULT_PROFILE)
    parser.add_argument("--base-token", default=DEFAULT_BASE_TOKEN)
    parser.add_argument("--table-id", default=DEFAULT_TABLE_ID)
    parser.add_argument("--env", type=Path, default=DEFAULT_ENV_PATH)
    parser.add_argument(
        "--hours",
        type=int,
        default=DEFAULT_HOURS,
        help="Rolling UTC hour buckets to refresh; defaults to 6",
    )
    parser.add_argument(
        "--now",
        help="Optional UTC reference timestamp for a deterministic run",
    )
    parser.add_argument(
        "--lark-cli",
        help="Optional path to lark-cli.cmd or the Node CLI entry point",
    )
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Print each aggregated UTC site-hour row",
    )
    parser.add_argument("--retries", type=int, default=DEFAULT_RETRIES)
    parser.add_argument(
        "--retry-base-delay",
        type=float,
        default=DEFAULT_RETRY_BASE_DELAY,
    )
    parser.add_argument("--auth-retries", type=int, default=DEFAULT_AUTH_RETRIES)
    parser.add_argument(
        "--auth-retry-base-delay",
        type=float,
        default=DEFAULT_AUTH_RETRY_BASE_DELAY,
    )
    parser.add_argument(
        "--auth-retry-factor",
        type=float,
        default=DEFAULT_AUTH_RETRY_FACTOR,
    )
    parser.add_argument(
        "--auth-retry-max-delay",
        type=float,
        default=DEFAULT_AUTH_RETRY_MAX_DELAY,
    )
    return parser


def main():
    sync(build_parser().parse_args())


if __name__ == "__main__":
    main()
