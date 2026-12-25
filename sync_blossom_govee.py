#!/usr/bin/env python3
"""Collect Blossom01 Govee readings and write them to the environment table."""

import argparse
import datetime as dt
import json
import os
import re
import sys
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from sync_environment_humidity import TABLE as DEFAULT_TABLE
from sync_environment_humidity import load_config

try:
    import pymysql
except ImportError:  # pragma: no cover - reported when a write is attempted
    pymysql = None


ROOT = Path(__file__).resolve().parent
API_BASE = "https://openapi.api.govee.com"
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
SITE_NAME = "Blossom01"
SITE_LATITUDE = 33.636697326771625
SITE_LONGITUDE = -95.36983386798595
DEFAULT_API_KEY_ENV = "GOVEE_BLOSSOM_API_KEY"
DEFAULT_LOCAL_ENV = ROOT / ".govee_blossom.local.env"
DEFAULT_CONFIG_PATH = Path("../功耗数据更新/config.toml")
WAREHOUSE_NAME = re.compile(r"^C0*(\d+)$", re.IGNORECASE)
TABLE_NAME = re.compile(r"^[A-Za-z0-9_]+$")

# Keep this order aligned with the table used by the other Govee collector.
INSERT_COLUMNS = (
    "weather_data_time_utc",
    "site_name",
    "site_temperature_c",
    "site_humidity_percent",
    "sampled_at_utc",
    "container_no",
    "container_temperature_c",
    "container_humidity_percent",
    "govee_device_name",
    "govee_device_id",
    "govee_sku",
)


class GoveeApiError(RuntimeError):
    pass


class GoveeDatabaseError(RuntimeError):
    pass


def api_request(api_key, path, method="GET", body=None, timeout=30):
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Govee-API-Key": api_key, "Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    request = Request(
        API_BASE + path,
        data=data,
        headers=headers,
        method=method,
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        detail = ""
        try:
            error_body = json.loads(exc.read().decode("utf-8"))
            detail = error_body.get("message") or error_body.get("msg") or ""
        except (UnicodeDecodeError, json.JSONDecodeError, OSError):
            pass
        suffix = f": {detail}" if detail else ""
        raise GoveeApiError(
            f"Govee API returned HTTP {exc.code}{suffix}"
        ) from None
    except URLError as exc:
        raise GoveeApiError(
            f"Could not reach Govee API: {exc.reason}"
        ) from None
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise GoveeApiError("Govee API returned invalid JSON") from None

    if result.get("code") not in (None, 200):
        message = result.get("message") or result.get("msg") or "API request failed"
        raise GoveeApiError(f"Govee API error {result['code']}: {message}")
    return result


def fetch_devices(api_key, timeout):
    result = api_request(
        api_key,
        "/router/api/v1/user/devices",
        timeout=timeout,
    )
    devices = result.get("data", [])
    if not isinstance(devices, list):
        raise GoveeApiError("Unexpected Govee device-list response")
    return [
        device for device in devices
        if str(device.get("sku") or "").upper() == "H5179"
    ]


def capability_values(payload):
    values = {}
    for capability in payload.get("capabilities", []):
        instance = capability.get("instance")
        state = capability.get("state", {})
        if instance:
            values[instance] = state.get("value")
    return values


def scalar_value(value, preferred_keys):
    if isinstance(value, dict):
        for key in preferred_keys:
            if key in value:
                return scalar_value(value[key], preferred_keys)
        return None
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return None


def normalize_online(value):
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)) and value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        normalized = value.strip().casefold()
        if normalized in ("true", "online", "1"):
            return True
        if normalized in ("false", "offline", "0"):
            return False
    return value


def fetch_device_state(api_key, device, timeout):
    result = api_request(
        api_key,
        "/router/api/v1/device/state",
        method="POST",
        body={
            "requestId": str(uuid.uuid4()),
            "payload": {
                "sku": device["sku"],
                "device": device["device"],
            },
        },
        timeout=timeout,
    )
    values = capability_values(result.get("payload", {}))
    temperature = values.get("sensorTemperature")
    humidity = values.get("sensorHumidity")
    temperature_unit = ""
    if isinstance(temperature, dict):
        temperature_unit = str(temperature.get("unit") or "")
    return {
        "online": normalize_online(scalar_value(
            values.get("online"),
            ("value", "online", "state"),
        )),
        "temperature": scalar_value(
            temperature,
            ("value", "currentTemperature", "temperature"),
        ),
        "temperature_unit": temperature_unit,
        "humidity": scalar_value(
            humidity,
            ("currentHumidity", "humidity", "value"),
        ),
    }


def fetch_site_weather(timeout):
    """Return the same site-weather fields used by the main Govee collector."""
    query = urlencode(
        {
            "latitude": round(SITE_LATITUDE, 6),
            "longitude": round(SITE_LONGITUDE, 6),
            "current": "temperature_2m,relative_humidity_2m",
            "temperature_unit": "celsius",
            "timezone": "UTC",
        }
    )
    request = Request(
        f"{OPEN_METEO_URL}?{query}",
        headers={
            "Accept": "application/json",
            "User-Agent": "miner-environment-collector/1.0",
        },
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        return None, f"Open-Meteo returned HTTP {exc.code}"
    except URLError as exc:
        return None, f"Could not reach Open-Meteo: {exc.reason}"
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, "Open-Meteo returned invalid JSON"

    current = payload.get("current") or {}
    temperature = number(current.get("temperature_2m"), 2)
    humidity = number(current.get("relative_humidity_2m"), 1)
    observed_at = current.get("time")
    fields = {
        "weather_data_time_utc": observed_at,
        "site_temperature_c": temperature,
        "site_humidity_percent": humidity,
    }
    if temperature is None or humidity is None or not observed_at:
        return fields, "Open-Meteo returned incomplete site weather"
    return fields, None


def utc_now():
    return dt.datetime.now(dt.timezone.utc)


def iso_utc(value):
    return value.astimezone(dt.timezone.utc).isoformat(timespec="seconds")


def hour_integer(value):
    return int(value.astimezone(dt.timezone.utc).strftime("%Y%m%d%H"))


def read_local_env(path):
    path = Path(path)
    values = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip("\"'")
    return values


def api_key_from_environment(api_key_env, local_env_path):
    api_key = os.environ.get(api_key_env, "").strip()
    if api_key:
        return api_key
    return read_local_env(local_env_path).get(api_key_env, "").strip()


def normalize_warehouse(device_name):
    text = str(device_name or "").strip()
    match = WAREHOUSE_NAME.fullmatch(text)
    if not match:
        return None
    return f"C{int(match.group(1)):02d}"


def number(value, places):
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if parsed != parsed or parsed in (float("inf"), float("-inf")):
        return None
    return round(parsed, places)


def fahrenheit_to_celsius(value):
    parsed = number(value, 6)
    if parsed is None:
        return None
    return round((parsed - 32) * 5 / 9, 2)


def temperature_celsius(value, unit):
    normalized_unit = str(unit or "").strip().casefold()
    if normalized_unit in ("c", "°c", "celsius", "centigrade"):
        return number(value, 2)
    return fahrenheit_to_celsius(value)


def collect_readings(api_key, timeout, sampled_at):
    devices = fetch_devices(api_key, timeout)
    readings = []
    errors = []
    seen_warehouses = set()

    for device in devices:
        name = str(device.get("deviceName") or "").strip()
        warehouse_name = normalize_warehouse(name)
        if not warehouse_name:
            errors.append(f"{name or device.get('device', '')}: unsupported name")
            continue

        try:
            state = fetch_device_state(api_key, device, timeout)
        except GoveeApiError as exc:
            errors.append(f"{name}: {exc}")
            continue

        online = state.get("online")
        temperature = temperature_celsius(
            state.get("temperature"),
            state.get("temperature_unit"),
        )
        humidity = number(state.get("humidity"), 1)
        if online is False:
            errors.append(f"{name}: offline")
            temperature = None
            humidity = None
        elif temperature is None or humidity is None:
            errors.append(f"{name}: missing temperature or humidity")
            temperature = None
            humidity = None

        if warehouse_name in seen_warehouses:
            errors.append(f"{name}: duplicate warehouse {warehouse_name}")
            continue

        seen_warehouses.add(warehouse_name)
        readings.append({
            "weather_data_time_utc": None,
            "site_name": SITE_NAME,
            "site_temperature_c": None,
            "site_humidity_percent": None,
            "sampled_at_utc": iso_utc(sampled_at),
            "container_no": warehouse_name,
            "container_temperature_c": temperature,
            "container_humidity_percent": humidity,
            "govee_device_name": name,
            "govee_device_id": str(device.get("device") or ""),
            "govee_sku": str(device.get("sku") or "H5179"),
        })

    readings.sort(key=lambda item: item["container_no"])
    return readings, errors


def utc_naive(value, required=True):
    text = str(value or "").strip()
    if not text:
        if required:
            raise GoveeDatabaseError("sampled_at_utc is required")
        return None
    try:
        parsed = dt.datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        raise GoveeDatabaseError(
            f"Invalid UTC timestamp: {text!r}"
        ) from None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc).replace(tzinfo=None)


def validate_table_name(value):
    table = str(value or "").strip()
    if not TABLE_NAME.fullmatch(table):
        raise GoveeDatabaseError(
            "Table name may contain only letters, digits and underscores"
        )
    return table


def prepare_database_rows(readings):
    if not readings:
        raise GoveeDatabaseError("No Govee rows to write")
    prepared = []
    for row in readings:
        sampled_at = utc_naive(row.get("sampled_at_utc"))
        prepared.append((
            utc_naive(row.get("weather_data_time_utc"), required=False),
            str(row.get("site_name") or "").strip(),
            row.get("site_temperature_c"),
            row.get("site_humidity_percent"),
            sampled_at,
            str(row.get("container_no") or "").strip(),
            row.get("container_temperature_c"),
            row.get("container_humidity_percent"),
            str(row.get("govee_device_name") or "").strip(),
            str(row.get("govee_device_id") or "").strip(),
            str(row.get("govee_sku") or "").strip() or None,
        ))
    return prepared


def replace_site_hour(config, readings, table=DEFAULT_TABLE):
    if pymysql is None:
        raise GoveeDatabaseError(
            "PyMySQL is required; run: python -m pip install PyMySQL"
        )

    table_name = validate_table_name(table)
    prepared = prepare_database_rows(readings)
    sampled_at = prepared[0][4]
    hour_start = sampled_at.replace(minute=0, second=0, microsecond=0)
    hour_end = hour_start + dt.timedelta(hours=1)
    columns = ", ".join(f"`{name}`" for name in INSERT_COLUMNS)
    placeholders = ", ".join(["%s"] * len(INSERT_COLUMNS))
    insert_sql = (
        f"INSERT INTO `{table_name}` ({columns}) VALUES ({placeholders})"
    )
    lock_name = f"govee_blossom01:{table_name}"[:64]

    try:
        connection = pymysql.connect(
            host=config["host"],
            port=int(config.get("port") or 3306),
            user=config["user"],
            password=config["password"],
            database=config.get("database") or None,
            charset="utf8mb4",
            autocommit=False,
            init_command="SET time_zone = '+00:00'",
            connect_timeout=10,
            read_timeout=60,
            write_timeout=60,
        )
    except Exception as exc:
        raise GoveeDatabaseError(
            f"Could not connect to MySQL: {exc}"
        ) from None

    cursor = connection.cursor()
    lock_acquired = False
    try:
        cursor.execute("SELECT GET_LOCK(%s, 30)", (lock_name,))
        result = cursor.fetchone()
        lock_acquired = bool(result and result[0] == 1)
        if not lock_acquired:
            raise GoveeDatabaseError(
                f"Could not acquire MySQL lock {lock_name}"
            )

        # Only replace this site's hour. Other sites may be writing concurrently.
        cursor.execute(
            f"""
DELETE FROM `{table_name}`
WHERE `site_name` = %s
  AND `sampled_at_utc` >= %s
  AND `sampled_at_utc` < %s
""",
            (SITE_NAME, hour_start, hour_end),
        )
        cursor.executemany(insert_sql, prepared)
        connection.commit()
        return len(prepared), hour_start
    except GoveeDatabaseError:
        connection.rollback()
        raise
    except Exception as exc:
        connection.rollback()
        raise GoveeDatabaseError(
            f"Could not write table {table_name}: {exc}"
        ) from None
    finally:
        if lock_acquired:
            try:
                cursor.execute("SELECT RELEASE_LOCK(%s)", (lock_name,))
            except Exception:
                pass
        cursor.close()
        connection.close()


def parse_args():
    parser = argparse.ArgumentParser(
        description=(
            "Read the current Blossom01 Govee values and replace the "
            "matching UTC hour in the environment table."
        )
    )
    parser.add_argument("--timeout", type=int, default=30)
    parser.add_argument(
        "--api-key-env",
        default=DEFAULT_API_KEY_ENV,
        help=f"Environment variable containing the key (default: {DEFAULT_API_KEY_ENV})",
    )
    parser.add_argument(
        "--local-env",
        type=Path,
        default=DEFAULT_LOCAL_ENV,
        help="Ignored local key file used when the environment variable is absent",
    )
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="TOML containing the [aux_db] MySQL settings",
    )
    parser.add_argument(
        "--table",
        default=DEFAULT_TABLE,
        help=f"Destination MySQL table (default: {DEFAULT_TABLE})",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Read and validate Govee data without writing MySQL",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    api_key = api_key_from_environment(args.api_key_env, args.local_env)
    if not api_key:
        print(
            f"Missing {args.api_key_env}. Set it in the environment or "
            f"{args.local_env}.",
            file=sys.stderr,
        )
        return 2

    sampled_at = utc_now()
    try:
        readings, errors = collect_readings(
            api_key,
            args.timeout,
            sampled_at,
        )
    except GoveeApiError as exc:
        print(f"Govee Blossom01 collection failed: {exc}", file=sys.stderr)
        return 1

    weather, weather_error = fetch_site_weather(args.timeout)
    if weather:
        for reading in readings:
            reading.update(weather)
    if weather_error:
        errors.append(weather_error)

    if not readings:
        print(
            "Govee Blossom01 returned no usable H5179 readings."
            + (f" {'; '.join(errors)}" if errors else ""),
            file=sys.stderr,
        )
        return 1

    online_count = sum(
        row["container_temperature_c"] is not None
        and row["container_humidity_percent"] is not None
        for row in readings
    )
    print(
        f"Govee Blossom01: {len(readings)} rows for UTC hour "
        f"{hour_integer(sampled_at)} ({online_count} with readings)."
    )
    for error in errors:
        print(f"Govee Blossom01 device warning: {error}", file=sys.stderr)

    if args.dry_run:
        print("Dry run: MySQL was not written.")
        return 0

    try:
        config = load_config(args.config)
        written, hour_start = replace_site_hour(
            config,
            readings,
            table=args.table,
        )
    except (OSError, ValueError, GoveeDatabaseError) as exc:
        print(f"Blossom01 MySQL write failed: {exc}", file=sys.stderr)
        return 1

    print(
        f"Wrote {written} Blossom01 rows to "
        f"data_warehouse.{args.table} for UTC hour "
        f"{hour_start.isoformat(timespec='hours')}Z."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
