"""Sync completed UTC-day site/container meter energy into a Lark Base table."""
import argparse
import datetime as dt
import json
import os
import random
import re
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

import sync_lark_power
import sync_supabase_power


DEFAULT_PROFILE = "miner-dashboard"
DEFAULT_BASE_TOKEN = "OsCdbte6DavJPNsfOpDl4b32gMg"
DEFAULT_TABLE_ID = "tblQHr2GFaljgHo6"
DEFAULT_RETRIES = 6
DEFAULT_RETRY_BASE_DELAY = 2.0
DEFAULT_AUTH_RETRIES = 3
DEFAULT_AUTH_RETRY_BASE_DELAY = 30.0
DEFAULT_AUTH_RETRY_FACTOR = 4.0
DEFAULT_AUTH_RETRY_MAX_DELAY = 300.0
BATCH_LIMIT = 200
UTC = dt.timezone.utc
BEIJING_TIMEZONE = dt.timezone(dt.timedelta(hours=8), name="Asia/Shanghai")

TIME_FIELD_ID = "fldKW8JRGv"
TIME_FIELD_NAME = "时间"
SITE_FIELD_ID = "fldcObjnol"
SITE_FIELD_NAME = "场地"
CONTAINER_FIELD_ID = "fld4HiofEY"
CONTAINER_FIELD_NAME = "矿箱"
STATUS_FIELD_ID = "fldn3KYI2X"
STATUS_FIELD_NAME = "状态"
ENERGY_FIELD_ID = "fldfwMRnnu"
ENERGY_FIELD_NAME = "用电量kWh"
TARGET_FIELD_IDS = (
    TIME_FIELD_ID,
    SITE_FIELD_ID,
    CONTAINER_FIELD_ID,
    STATUS_FIELD_ID,
    ENERGY_FIELD_ID,
)

STATUS_MISSING = "缺失"
ENERGY_QUANTUM = Decimal("0.1")

DEFAULT_LARK_OPEN_API_BASE = "https://open.larksuite.com/open-apis"
DEFAULT_NOTIFY_TIMEOUT = 20
DEFAULT_STATUS_SERVICE = "Meter Daily Energy Sync"
DEFAULT_STATUS_ENVIRONMENT = "prod"
DEFAULT_STATUS_JOB = "meter_daily_energy_sync"
TENANT_TOKEN_PATH = "/auth/v3/tenant_access_token/internal"
SEND_TO_CHAT_PATH = "/im/v1/messages?receive_id_type=chat_id"

SENSITIVE_ASSIGNMENT = re.compile(
    r"(?i)\b("
    r"password|passwd|secret|secretkey|access_key|accesskey|api_key|"
    r"apikey|app_secret|tenant_access_token|token|authorization|"
    r"webhook_url|supabase_key"
    r")\b"
    r"(\s*[=:]\s*)([^\s,;]+)"
)


class ConfigurationError(ValueError):
    """Raised when required local configuration is missing or invalid."""


class NotificationError(RuntimeError):
    """Raised when Lark authentication or operational notification fails."""


@dataclass(frozen=True)
class SendResult:
    message_id: str
    response_code: int = 0


@dataclass(frozen=True)
class NotificationSettings:
    lark_app_id: str
    lark_app_secret: str = field(repr=False)
    status_chat_id: str = field(repr=False)
    lark_open_api_base: str = DEFAULT_LARK_OPEN_API_BASE
    status_service: str = DEFAULT_STATUS_SERVICE
    status_environment: str = DEFAULT_STATUS_ENVIRONMENT
    status_job: str = DEFAULT_STATUS_JOB
    http_timeout: int = DEFAULT_NOTIFY_TIMEOUT


def normalize_utc_datetime(value, field_name="timestamp"):
    if isinstance(value, dt.datetime):
        parsed = value
    else:
        text = str(value or "").strip()
        if not text:
            raise ValueError(f"{field_name} is empty")
        normalized = text
        if normalized.endswith((" UTC", "utc")):
            normalized = normalized[:-3].rstrip()
        elif normalized.endswith("z"):
            normalized = normalized[:-1] + "+00:00"
        try:
            parsed = sync_supabase_power.parse_timestamp(
                normalized,
                field_name,
            )
        except ValueError as exc:
            raise ValueError(
                f"Unsupported {field_name} value: {value!r}"
            ) from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def parse_report_date(value):
    if isinstance(value, dt.datetime):
        return normalize_utc_datetime(value, "date").date()
    if isinstance(value, dt.date):
        return value
    text = str(value or "").strip()
    try:
        return dt.date.fromisoformat(text)
    except ValueError as exc:
        raise ValueError(
            f"Invalid UTC report date {value!r}; expected YYYY-MM-DD"
        ) from exc


def resolve_report_window(report_date=None, now=None):
    """Return the completed UTC day and its two 00:00 UTC boundaries."""
    if report_date is not None:
        target_date = parse_report_date(report_date)
    else:
        current = normalize_utc_datetime(
            now or dt.datetime.now(UTC),
            "now",
        )
        target_date = current.date() - dt.timedelta(days=1)
    start = dt.datetime.combine(target_date, dt.time.min, tzinfo=UTC)
    end = start + dt.timedelta(days=1)
    return target_date, start, end


def utc_day_timestamp(value):
    return parse_report_date(value).isoformat() + "T00:00:00Z"


def format_utc_timestamp(value):
    return normalize_utc_datetime(value, "timestamp").strftime(
        "%Y-%m-%d %H:%M:%SZ"
    )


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


def fetch_meter_page(base_url, key, boundary, offset):
    end_exclusive = boundary + dt.timedelta(hours=1)
    endpoint = f"{base_url}/rest/v1/{sync_supabase_power.TABLE}"
    query = urllib.parse.urlencode([
        (
            "select",
            "site_id,container_name,hour_bucket,recorded_at,"
            "total_active_energy,has_error,error_message",
        ),
        ("hour_bucket", f"gte.{boundary.isoformat()}"),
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
            "User-Agent": "warehouse-meter-daily-energy-sync/1.0",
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


def fetch_meter_rows(base_url, key, boundary):
    rows = []
    for page in range(sync_supabase_power.MAX_PAGES):
        batch = fetch_meter_page(
            base_url,
            key,
            boundary,
            page * sync_supabase_power.PAGE_SIZE,
        )
        rows.extend(batch)
        if len(batch) < sync_supabase_power.PAGE_SIZE:
            return rows
    raise RuntimeError(
        "Supabase result exceeded "
        f"{sync_supabase_power.MAX_PAGES * sync_supabase_power.PAGE_SIZE} rows "
        f"for UTC boundary {boundary.isoformat()}"
    )


def select_boundary_samples(raw_rows, boundary):
    """Select the valid reading nearest the UTC 00:00 boundary per container."""
    boundary = normalize_utc_datetime(boundary, "boundary")
    end_exclusive = boundary + dt.timedelta(hours=1)
    selected = {}
    closest_distance = {}
    observed = {}
    stats = {
        "raw": len(raw_rows),
        "error_rows": 0,
        "invalid_energy_rows": 0,
        "ignored_out_of_range": 0,
    }

    for raw in raw_rows:
        try:
            bucket = normalize_utc_datetime(
                raw.get("hour_bucket"),
                "hour_bucket",
            )
            recorded_at = normalize_utc_datetime(
                raw.get("recorded_at"),
                "recorded_at",
            )
        except (TypeError, ValueError) as exc:
            raise ValueError(
                "Invalid power_meter_readings timestamp row: "
                f"{raw!r}"
            ) from exc
        if not boundary <= bucket < end_exclusive:
            stats["ignored_out_of_range"] += 1
            continue

        try:
            site = sync_supabase_power.canonical_site(raw.get("site_id"))
            container = sync_supabase_power.normalize_warehouse(
                raw.get("container_name")
            )
        except ValueError as exc:
            raise ValueError(
                f"Invalid power_meter_readings row: {raw!r}"
            ) from exc

        key = (site.casefold(), container)
        observed[key] = {
            "site": site,
            "container": container,
        }
        if truthy_flag(raw.get("has_error")):
            stats["error_rows"] += 1
            continue

        energy = decimal_or_none(raw.get("total_active_energy"))
        if energy is None or energy < 0:
            stats["invalid_energy_rows"] += 1
            continue

        distance = abs((recorded_at - boundary).total_seconds())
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
                "container": container,
                "energy": energy,
                "recorded_at": recorded_at,
                "hour_bucket": bucket,
            }
            closest_distance[key] = distance

    stats["selected_rows"] = len(selected)
    stats["observed_rows"] = len(observed)
    return selected, observed, stats


def calculate_daily_energy(
    start_rows,
    end_rows,
    start_boundary,
    end_boundary,
    report_date,
):
    """Compute completed-day energy for every container observed at a boundary."""
    start_boundary = normalize_utc_datetime(start_boundary, "start_boundary")
    end_boundary = normalize_utc_datetime(end_boundary, "end_boundary")
    target_date = parse_report_date(report_date)
    if end_boundary - start_boundary != dt.timedelta(days=1):
        raise ValueError(
            "Daily energy boundaries must be exactly 24 hours apart"
        )

    start_selected, start_observed, start_stats = select_boundary_samples(
        start_rows,
        start_boundary,
    )
    end_selected, end_observed, end_stats = select_boundary_samples(
        end_rows,
        end_boundary,
    )

    observed_keys = set(start_observed) | set(end_observed)
    if not observed_keys:
        raise ValueError(
            "Supabase returned no meter energy rows at either UTC boundary "
            f"{start_boundary.isoformat()} or {end_boundary.isoformat()}"
        )

    rows = []
    missing_rows = 0
    for key in sorted(observed_keys, key=lambda item: (item[0], item[1])):
        identity = start_observed.get(key) or end_observed[key]
        start_sample = start_selected.get(key)
        end_sample = end_selected.get(key)
        missing_reason = None
        if start_sample is None:
            missing_reason = "start_missing_or_invalid"
        elif end_sample is None:
            missing_reason = "end_missing_or_invalid"
        elif end_sample["energy"] < start_sample["energy"]:
            missing_reason = "negative_difference"

        if missing_reason is not None:
            status = STATUS_MISSING
            energy = None
            missing_rows += 1
        else:
            status = ""
            energy = (
                end_sample["energy"] - start_sample["energy"]
            ).quantize(ENERGY_QUANTUM, rounding=ROUND_HALF_UP)

        rows.append({
            "report_date": target_date.isoformat(),
            "timestamp": utc_day_timestamp(target_date),
            "site": identity["site"],
            "container": identity["container"],
            "status": status,
            "energy": energy,
            "missing_reason": missing_reason,
            "start_energy": (
                start_sample["energy"] if start_sample else None
            ),
            "end_energy": (
                end_sample["energy"] if end_sample else None
            ),
        })

    stats = {
        "raw": start_stats["raw"] + end_stats["raw"],
        "start_raw": start_stats["raw"],
        "end_raw": end_stats["raw"],
        "error_rows": (
            start_stats["error_rows"] + end_stats["error_rows"]
        ),
        "invalid_energy_rows": (
            start_stats["invalid_energy_rows"]
            + end_stats["invalid_energy_rows"]
        ),
        "ignored_out_of_range": (
            start_stats["ignored_out_of_range"]
            + end_stats["ignored_out_of_range"]
        ),
        "selected_start_rows": start_stats["selected_rows"],
        "selected_end_rows": end_stats["selected_rows"],
        "expected_rows": len(rows),
        "missing_rows": missing_rows,
    }
    return rows, stats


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
    with tempfile.TemporaryDirectory(prefix="meter-daily-lark-") as temp_dir:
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
            for field_id in TARGET_FIELD_IDS:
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
                    delay = retry_delay(attempt, retry_base_delay)
                    print(
                        "Daily energy Lark table read failed; retrying in "
                        f"{delay:.1f}s ({attempt + 1}/{retries}).",
                        flush=True,
                    )
                    time.sleep(delay)
                    continue
                error = payload.get("error") or payload or detail[:2000]
                raise RuntimeError(
                    "Daily energy Lark table record-list failed with exit "
                    f"code {process.returncode}: {error}"
                )
            else:
                raise RuntimeError(
                    "Daily energy Lark table record-list exhausted its "
                    "retry budget"
                )

            if not manifest_path.exists():
                raise RuntimeError(
                    "Daily energy Lark table record-list did not create its "
                    "manifest"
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
                    "Daily energy Lark table pagination stopped without a "
                    "usable next_offset"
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


def parse_cell_date(value):
    if cell_is_empty(value):
        return None
    if isinstance(value, (list, tuple)):
        if len(value) != 1:
            raise ValueError(f"Unsupported Lark datetime cell: {value!r}")
        return parse_cell_date(value[0])
    if isinstance(value, dict):
        for key in ("timestamp", "value", "text", "name"):
            if key in value and not cell_is_empty(value[key]):
                return parse_cell_date(value[key])
        raise ValueError(f"Unsupported Lark datetime cell: {value!r}")

    if isinstance(value, bool):
        raise ValueError(f"Unsupported Lark datetime cell: {value!r}")
    if isinstance(value, (int, float, Decimal)):
        numeric = Decimal(str(value))
        if abs(numeric) >= Decimal("100000000000"):
            numeric /= Decimal("1000")
        if abs(numeric) < Decimal("1000000000"):
            raise ValueError(f"Unsupported Lark datetime cell: {value!r}")
        return dt.datetime.fromtimestamp(
            float(numeric),
            tz=UTC,
        ).date()

    text = str(value).strip()
    if re.fullmatch(r"\d+(?:\.\d+)?", text):
        numeric = Decimal(text)
        if abs(numeric) >= Decimal("1000000000"):
            return parse_cell_date(numeric)

    for pattern in ("%Y/%m/%d", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(text, pattern).date()
        except ValueError:
            continue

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
    return parsed.astimezone(UTC).date()


def canonical_container_cell(value):
    text = sync_lark_power.field_text(value).strip()
    if not text:
        return ""
    try:
        return sync_supabase_power.normalize_warehouse(text)
    except ValueError:
        return text.casefold()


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

        time_value = field_value(
            fields,
            TIME_FIELD_ID,
            TIME_FIELD_NAME,
        )
        site_value = field_value(
            fields,
            SITE_FIELD_ID,
            SITE_FIELD_NAME,
        )
        container_value = field_value(
            fields,
            CONTAINER_FIELD_ID,
            CONTAINER_FIELD_NAME,
        )
        status_value = field_value(
            fields,
            STATUS_FIELD_ID,
            STATUS_FIELD_NAME,
        )
        energy_value = field_value(
            fields,
            ENERGY_FIELD_ID,
            ENERGY_FIELD_NAME,
        )
        if all(cell_is_empty(value) for value in (
            time_value,
            site_value,
            container_value,
            status_value,
            energy_value,
        )):
            placeholders.append(record_id)
            continue

        if (
            cell_is_empty(time_value)
            or cell_is_empty(site_value)
            or cell_is_empty(container_value)
        ):
            raise ValueError(
                f"Lark record {record_id} has an incomplete "
                "time/site/container key"
            )

        report_date = parse_cell_date(time_value)
        site = sync_lark_power.field_text(site_value).strip()
        container_text = sync_lark_power.field_text(
            container_value
        ).strip()
        container_key = canonical_container_cell(container_value)
        if not site or not container_key:
            raise ValueError(
                f"Lark record {record_id} has an empty site/container value"
            )
        status = sync_lark_power.field_text(status_value).strip()
        energy = None
        if not cell_is_empty(energy_value):
            energy = decimal_or_none(energy_value)
            if energy is None:
                raise ValueError(
                    f"Lark record {record_id} has an invalid energy value: "
                    f"{energy_value!r}"
                )

        key = (
            report_date.isoformat(),
            site.casefold(),
            container_key.casefold(),
        )
        if key in existing:
            raise ValueError(
                "Duplicate Lark daily energy row for "
                f"{key[0]} / {site} / {container_text}: "
                f"{existing[key]['record_id']} and {record_id}"
            )
        existing[key] = {
            "record_id": record_id,
            "site": site,
            "container": container_text,
            "status": status,
            "energy": energy,
        }
    return existing, placeholders


def build_write_plan(existing, rows):
    creates = []
    updates = {}
    unchanged = 0
    for row in rows:
        key = (
            row["report_date"],
            row["site"].casefold(),
            row["container"].casefold(),
        )
        desired_status = row["status"]
        desired_energy = row["energy"]
        fields = {
            TIME_FIELD_ID: row["timestamp"],
            SITE_FIELD_ID: [row["site"]],
            CONTAINER_FIELD_ID: row["container"],
            STATUS_FIELD_ID: desired_status or None,
            ENERGY_FIELD_ID: (
                float(desired_energy)
                if desired_energy is not None
                else None
            ),
        }
        current = existing.get(key)
        if current is None:
            creates.append(fields)
        elif (
            current["status"] == desired_status
            and current["energy"] == desired_energy
        ):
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
                f"Daily energy Lark {shortcut} failed; retrying in "
                f"{delay:.1f}s ({attempt + 1}/{retries}).",
                flush=True,
            )
            time.sleep(delay)
            continue
        error = parsed.get("error") or parsed or detail[:2000]
        raise RuntimeError(
            f"Daily energy Lark {shortcut} failed with exit code "
            f"{process.returncode}: {error}"
        )
    raise RuntimeError(
        f"Daily energy Lark {shortcut} exhausted its retry budget"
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
        )


def _first_value(environ, keys):
    for key in keys:
        value = environ.get(key)
        if value is not None and str(value).strip():
            return str(value).strip()
    return None


def load_supabase_settings(environ=None):
    values = {
        str(key): str(value)
        for key, value in (os.environ if environ is None else environ).items()
        if value is not None
    }

    base_url = _first_value(values, ("SUPABASE_URL",))
    key = _first_value(values, ("SUPABASE_KEY",))
    missing = [
        name
        for name, value in (
            ("SUPABASE_URL", base_url),
            ("SUPABASE_KEY", key),
        )
        if not value
    ]
    if missing:
        raise ValueError(
            "Missing shared environment settings: " + ", ".join(missing)
        )
    return base_url.rstrip("/"), key


def load_notification_settings(environ=None, required=True):
    values = {
        str(key): str(value)
        for key, value in (os.environ if environ is None else environ).items()
        if value is not None
    }

    app_id = _first_value(
        values,
        (
            "CORE_LARK_APP_ID",
            "METER_DAILY_LARK_APP_ID",
            "ZERO_HASHRATE_LARK_APP_ID",
            "LARK_APP_ID",
            "APP_ID",
        ),
    )
    app_secret = _first_value(
        values,
        (
            "CORE_LARK_APP_SECRET",
            "METER_DAILY_LARK_APP_SECRET",
            "ZERO_HASHRATE_LARK_APP_SECRET",
            "LARK_APP_SECRET",
            "APP_SECRET",
        ),
    )
    chat_id = _first_value(
        values,
        (
            "CHAT_TDTC_ALERT",
            "METER_DAILY_STATUS_CHAT_ID",
            "MINER_RESTART_STATUS_CHAT_ID",
            "ZERO_HASHRATE_STATUS_CHAT_ID",
        ),
    )
    missing = []
    if not app_id:
        missing.append(
            "CORE_LARK_APP_ID / METER_DAILY_LARK_APP_ID / "
            "ZERO_HASHRATE_LARK_APP_ID / LARK_APP_ID / APP_ID"
        )
    if not app_secret:
        missing.append(
            "CORE_LARK_APP_SECRET / METER_DAILY_LARK_APP_SECRET / "
            "ZERO_HASHRATE_LARK_APP_SECRET / LARK_APP_SECRET / APP_SECRET"
        )
    if not chat_id:
        missing.append(
            "CHAT_TDTC_ALERT / METER_DAILY_STATUS_CHAT_ID / "
            "MINER_RESTART_STATUS_CHAT_ID / ZERO_HASHRATE_STATUS_CHAT_ID"
        )
    if required and missing:
        raise ConfigurationError(
            "Missing TD Alert notification settings: " + "; ".join(missing)
        )
    if chat_id:
        validate_chat_id(chat_id)

    timeout_text = _first_value(
        values,
        ("METER_DAILY_HTTP_TIMEOUT", "LARK_HTTP_TIMEOUT"),
    ) or str(DEFAULT_NOTIFY_TIMEOUT)
    try:
        timeout = int(timeout_text)
    except ValueError as exc:
        raise ConfigurationError(
            f"METER_DAILY_HTTP_TIMEOUT must be an integer, got {timeout_text!r}"
        ) from exc
    if timeout < 1:
        raise ConfigurationError("METER_DAILY_HTTP_TIMEOUT must be at least 1")

    return NotificationSettings(
        lark_app_id=app_id or "",
        lark_app_secret=app_secret or "",
        status_chat_id=chat_id or "",
        lark_open_api_base=_first_value(
            values,
            (
                "METER_DAILY_LARK_OPEN_API_BASE",
                "LARK_OPEN_API_BASE",
            ),
        ) or DEFAULT_LARK_OPEN_API_BASE,
        status_service=_first_value(
            values,
            ("METER_DAILY_STATUS_SERVICE",),
        ) or DEFAULT_STATUS_SERVICE,
        status_environment=_first_value(
            values,
            ("METER_DAILY_STATUS_ENVIRONMENT",),
        ) or DEFAULT_STATUS_ENVIRONMENT,
        status_job=_first_value(
            values,
            ("METER_DAILY_STATUS_JOB",),
        ) or DEFAULT_STATUS_JOB,
        http_timeout=timeout,
    )


def validate_chat_id(chat_id):
    value = str(chat_id or "").strip()
    if not value.startswith("oc_"):
        raise ConfigurationError(
            "Invalid TD Alert group chat ID; expected a value starting with oc_"
        )
    if any(character.isspace() for character in value):
        raise ConfigurationError("Invalid TD Alert group chat ID")
    return value


def _post_json(url, payload, token=None, timeout=20, transport=None):
    if transport is not None:
        return transport(url, payload, token)
    headers = {"Content-Type": "application/json; charset=utf-8"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise NotificationError(
            f"Lark API returned HTTP {exc.code}: {body}"
        ) from exc
    except urllib.error.URLError as exc:
        raise NotificationError(
            f"Could not connect to Lark Open API: {exc.reason}"
        ) from exc
    try:
        return json.loads(body)
    except ValueError as exc:
        raise NotificationError(
            f"Lark API returned invalid JSON: {body}"
        ) from exc


class LarkOpenApiClient:
    def __init__(
        self,
        app_id,
        app_secret,
        open_api_base=DEFAULT_LARK_OPEN_API_BASE,
        timeout=DEFAULT_NOTIFY_TIMEOUT,
        transport=None,
    ):
        self.app_id = str(app_id or "").strip()
        self.app_secret = str(app_secret or "").strip()
        self.open_api_base = str(open_api_base or "").rstrip("/")
        self.timeout = int(timeout)
        self.transport = transport
        self._tenant_token = None

    def request(self, path, payload=None, token=None):
        return _post_json(
            self.open_api_base + path,
            payload or {},
            token=token,
            timeout=self.timeout,
            transport=self.transport,
        )

    def tenant_access_token(self):
        if self._tenant_token:
            return self._tenant_token
        if not self.app_id or not self.app_secret:
            raise NotificationError(
                "Lark App ID and App Secret are required"
            )
        response = self.request(
            TENANT_TOKEN_PATH,
            {
                "app_id": self.app_id,
                "app_secret": self.app_secret,
            },
        )
        if response.get("code") != 0:
            raise NotificationError(
                "Could not obtain tenant access token: "
                f"code={response.get('code')}, msg={response.get('msg')}"
            )
        token = str(response.get("tenant_access_token") or "").strip()
        if not token:
            raise NotificationError(
                "Lark token response did not contain a token"
            )
        self._tenant_token = token
        return token

    def send_card_to_chat_id(self, chat_id, card):
        token = self.tenant_access_token()
        response = self.request(
            SEND_TO_CHAT_PATH,
            {
                "receive_id": validate_chat_id(chat_id),
                "msg_type": "interactive",
                "content": json.dumps(card, ensure_ascii=False),
            },
            token=token,
        )
        if response.get("code") != 0:
            raise NotificationError(
                "Lark message send failed: "
                f"code={response.get('code')}, msg={response.get('msg')}"
            )
        data = response.get("data") or {}
        message_id = str(data.get("message_id") or "").strip()
        if not message_id:
            raise NotificationError(
                "Lark reported success without returning a message_id"
            )
        return SendResult(
            message_id=message_id,
            response_code=int(response.get("code", 0)),
        )


def format_status_timestamp(now=None):
    current = now or dt.datetime.now(UTC)
    current = normalize_utc_datetime(current, "now")
    return current.astimezone(BEIJING_TIMEZONE).strftime(
        "%Y-%m-%d %H:%M:%S"
    )


def redact_sensitive(message, secrets=()):
    text = str(message or "")
    for secret in secrets:
        secret = str(secret or "")
        if secret:
            text = text.replace(secret, "***")
    return SENSITIVE_ASSIGNMENT.sub(r"\1\2***", text)


def compact_exception_log(exc, max_characters=1200):
    chain = []
    seen = set()
    current = exc
    while current is not None and id(current) not in seen and len(chain) < 4:
        chain.append(current)
        seen.add(id(current))
        current = current.__cause__ or current.__context__

    lines = []
    for index, item in enumerate(chain):
        frames = traceback.extract_tb(item.__traceback__)
        if frames:
            frame = frames[-1]
            location = "{0}:{1} in {2}".format(
                Path(frame.filename).name,
                frame.lineno,
                frame.name,
            )
        else:
            location = "unknown location"
        prefix = "" if index == 0 else "Caused by "
        lines.append(
            f"{prefix}{type(item).__name__} at {location}"
        )
        message = " ".join(str(item).split())
        if message:
            lines.append(message[:400])

    text = "\n".join(lines).strip() or type(exc).__name__
    if len(text) > max_characters:
        text = text[:max_characters - 3].rstrip() + "..."
    return text


def _status_card(content, failed=False, error_log=None):
    elements = [
        {
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": content,
            },
        }
    ]
    if error_log:
        safe_log = str(error_log).replace("```", "'''").strip()
        elements.extend([
            {"tag": "hr"},
            {
                "tag": "markdown",
                "content": "**错误日志：**",
            },
            {
                "tag": "div",
                "text": {
                    "tag": "plain_text",
                    "content": safe_log,
                },
            },
        ])
    return {
        "config": {"wide_screen_mode": True},
        "header": {
            "template": "red" if failed else "green",
            "title": {
                "tag": "plain_text",
                "content": "🚨 运维通知",
            },
        },
        "elements": elements,
    }


def build_success_status_card(
    service,
    environment,
    job,
    summary,
    timestamp=None,
):
    sites = "、".join(summary.get("sites") or []) or "无"
    lines = [
        f"**服务：** {service}",
        f"**环境：** {environment}",
        f"**任务：** {job}",
        "**状态：** 成功",
        (
            "**统计日期：** "
            f"{summary['report_date']}（UTC）"
        ),
        (
            "**数据边界：** "
            f"{format_utc_timestamp(summary['start_boundary'])} -> "
            f"{format_utc_timestamp(summary['end_boundary'])}"
        ),
        f"**场地：** {sites}",
        (
            "**写入结果：** "
            f"新增 {summary['created']}，更新 {summary['updated']}，"
            f"未变化 {summary['unchanged']}，缺失 {summary['missing']}"
        ),
        (
            "**数据规模：** "
            f"{summary['site_count']} 个场地，"
            f"{summary['container_count']} 个矿箱"
        ),
        f"**耗时：** {summary.get('elapsed_seconds', 0):.1f} 秒",
        f"**时间：** {timestamp or format_status_timestamp()}",
    ]
    return _status_card("\n".join(lines), failed=False)


def build_failure_status_card(
    service,
    environment,
    job,
    stage,
    exc,
    timestamp=None,
    secrets=(),
    error_log=None,
):
    error_text = redact_sensitive(str(exc), secrets)
    if error_log is None:
        error_log = compact_exception_log(exc)
    error_log = redact_sensitive(error_log, secrets)
    lines = [
        f"**服务：** {service}",
        f"**环境：** {environment}",
        f"**任务：** {job}",
        "**状态：** 失败",
        f"**错误位置：** {stage}",
        f"**说明：** 任务执行失败：{error_text[:500]}",
        f"**时间：** {timestamp or format_status_timestamp()}",
    ]
    return _status_card(
        "\n".join(lines),
        failed=True,
        error_log=error_log,
    )


def send_status_card(client, chat_id, card):
    return client.send_card_to_chat_id(
        validate_chat_id(chat_id),
        card,
    )


def sync(args, set_stage=None, secrets=None):
    started = time.monotonic()

    def mark(stage):
        if set_stage is not None:
            set_stage(stage)

    mark("解析 UTC 统计日期")
    report_date, start_boundary, end_boundary = resolve_report_window(
        args.date,
        args.now,
    )
    mark("读取 Supabase 配置")
    base_url, key = load_supabase_settings()
    if secrets is not None:
        secrets.append(key)

    mark("查询 Supabase 电表读数")
    start_rows = fetch_meter_rows(base_url, key, start_boundary)
    end_rows = fetch_meter_rows(base_url, key, end_boundary)

    mark("计算每日矿箱用电量")
    rows, stats = calculate_daily_energy(
        start_rows,
        end_rows,
        start_boundary,
        end_boundary,
        report_date,
    )

    mark("查找并校验 Lark CLI")
    command = sync_lark_power.find_lark_command(args.lark_cli)
    sync_lark_power.ensure_user_auth(
        command,
        args.profile,
        args.auth_retries,
        args.auth_retry_base_delay,
        args.auth_retry_factor,
        args.auth_retry_max_delay,
    )

    mark("读取目标多维表格")
    target_items = fetch_target_records(
        command,
        args.profile,
        args.base_token,
        args.table_id,
        args.retries,
        args.retry_base_delay,
    )
    existing, placeholders = target_existing_records(target_items)

    mark("生成幂等写入计划")
    creates, updates, unchanged = build_write_plan(existing, rows)
    if not args.dry_run:
        mark("写入用电量记录")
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

    sites = sorted({row["site"] for row in rows}, key=str.casefold)
    containers = sorted({row["container"] for row in rows})
    missing = sum(
        1 for row in rows if row["status"] == STATUS_MISSING
    )
    return {
        "report_date": report_date.isoformat(),
        "start_boundary": start_boundary.isoformat(),
        "end_boundary": end_boundary.isoformat(),
        "rows": rows,
        "stats": stats,
        "created": len(creates),
        "updated": len(updates),
        "unchanged": unchanged,
        "missing": missing,
        "placeholders": placeholders,
        "sites": sites,
        "site_count": len(sites),
        "container_count": len(containers),
        "elapsed_seconds": time.monotonic() - started,
    }


def _write_json_file(path, payload):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def _render_summary(result, action):
    stats = result["stats"]
    print(
        f"{action} {len(result['rows'])} daily site-container rows for "
        f"{result['report_date']} UTC "
        f"({format_utc_timestamp(result['start_boundary'])} -> "
        f"{format_utc_timestamp(result['end_boundary'])}): "
        f"created={result['created']}, updated={result['updated']}, "
        f"unchanged={result['unchanged']}, missing={result['missing']}, "
        f"sites={result['site_count']}, containers={result['container_count']}, "
        f"raw={stats['raw']}, errors_excluded={stats['error_rows']}, "
        f"invalid_energy_excluded={stats['invalid_energy_rows']}, "
        f"placeholders_preserved={len(result['placeholders'])}."
    )
    if result.get("status_message_id"):
        print(
            "TD Alert operational notification sent: "
            f"message_id={result['status_message_id']}"
        )


def build_parser():
    parser = argparse.ArgumentParser(
        description=(
            "计算前一个完整 UTC 自然日各场地各矿箱的用电量，并按字段 ID "
            "写入 Lark 多维表格。"
        )
    )
    parser.add_argument("--profile", default=DEFAULT_PROFILE)
    parser.add_argument("--base-token", default=DEFAULT_BASE_TOKEN)
    parser.add_argument("--table-id", default=DEFAULT_TABLE_ID)
    date_group = parser.add_mutually_exclusive_group()
    date_group.add_argument(
        "--date",
        help="统计 UTC 日期 YYYY-MM-DD；默认取 UTC 昨天",
    )
    date_group.add_argument(
        "--now",
        help="可选的 UTC 参考时间，用于确定性运行或验证",
    )
    parser.add_argument(
        "--lark-cli",
        help="可选的 lark-cli.cmd 或 Node CLI 入口路径",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="只读查询并预览结果；不写表，也不发送运维通知",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="打印每个场地矿箱的用电量或缺失状态",
    )
    parser.add_argument(
        "--card-output",
        type=Path,
        help="把本次成功或失败运维卡 JSON 保存到指定路径",
    )
    parser.add_argument("--retries", type=int, default=DEFAULT_RETRIES)
    parser.add_argument(
        "--retry-base-delay",
        type=float,
        default=DEFAULT_RETRY_BASE_DELAY,
    )
    parser.add_argument(
        "--auth-retries",
        type=int,
        default=DEFAULT_AUTH_RETRIES,
    )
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


def _configure_utf8_stdio():
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")


def _notification_identity(settings):
    if settings is None:
        return (
            DEFAULT_STATUS_SERVICE,
            DEFAULT_STATUS_ENVIRONMENT,
            DEFAULT_STATUS_JOB,
        )
    return (
        settings.status_service,
        settings.status_environment,
        settings.status_job,
    )


def main(argv=None):
    _configure_utf8_stdio()
    args = build_parser().parse_args(argv)
    settings = None
    result = None
    secrets = []
    stage_box = ["初始化"]
    started = time.monotonic()

    def set_stage(stage):
        stage_box[0] = stage

    try:
        if not args.dry_run:
            set_stage("加载 TD Alert 通知配置")
            settings = load_notification_settings(required=True)
            if settings.lark_app_secret:
                secrets.append(settings.lark_app_secret)

        set_stage("执行用电量同步")
        result = sync(args, set_stage=set_stage, secrets=secrets)
        result["elapsed_seconds"] = time.monotonic() - started
        service, environment, job = _notification_identity(settings)

        if args.dry_run:
            card = build_success_status_card(
                service,
                environment,
                job,
                result,
            )
            if args.card_output:
                _write_json_file(args.card_output, card)
            _render_summary(result, "Would sync")
            print(
                "DRY-RUN: 未写入 Lark 多维表格，也未发送 TD Alert "
                "运维通知。"
            )
            if args.verbose:
                for row in result["rows"]:
                    if row["status"] == STATUS_MISSING:
                        value = STATUS_MISSING
                    else:
                        value = f"{row['energy']} kWh"
                    print(
                        f"{row['report_date']} {row['site']} "
                        f"{row['container']} {value}"
                    )
            return 0

        card = build_success_status_card(
            service,
            environment,
            job,
            result,
        )
        if args.card_output:
            _write_json_file(args.card_output, card)
        set_stage("发送成功运维通知")
        client = LarkOpenApiClient(
            settings.lark_app_id,
            settings.lark_app_secret,
            settings.lark_open_api_base,
            timeout=settings.http_timeout,
        )
        notification = send_status_card(
            client,
            settings.status_chat_id,
            card,
        )
        result["status_message_id"] = notification.message_id
        _render_summary(result, "Synced")
        if args.verbose:
            for row in result["rows"]:
                if row["status"] == STATUS_MISSING:
                    value = STATUS_MISSING
                else:
                    value = f"{row['energy']} kWh"
                print(
                    f"{row['report_date']} {row['site']} "
                    f"{row['container']} {value}"
                )
        return 0
    except KeyboardInterrupt:
        print("Interrupted", file=sys.stderr)
        return 130
    except Exception as exc:
        safe_error = redact_sensitive(str(exc), secrets)
        print(f"ERROR: {safe_error}", file=sys.stderr)
        if not args.dry_run and settings is not None:
            try:
                service, environment, job = _notification_identity(settings)
                failure_card = build_failure_status_card(
                    service,
                    environment,
                    job,
                    stage_box[0],
                    exc,
                    secrets=secrets,
                )
                if args.card_output:
                    _write_json_file(args.card_output, failure_card)
                client = LarkOpenApiClient(
                    settings.lark_app_id,
                    settings.lark_app_secret,
                    settings.lark_open_api_base,
                    timeout=settings.http_timeout,
                )
                notification = send_status_card(
                    client,
                    settings.status_chat_id,
                    failure_card,
                )
                print(
                    "失败运维通知已发送到 TD Alert 群："
                    f"message_id={notification.message_id}",
                    file=sys.stderr,
                )
            except Exception as notification_exc:
                safe_notification_error = redact_sensitive(
                    str(notification_exc),
                    secrets,
                )
                print(
                    "WARNING: 失败运维通知发送失败："
                    f"{safe_notification_error}",
                    file=sys.stderr,
                )
        return 1


if __name__ == "__main__":
    sys.exit(main())
