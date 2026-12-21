import datetime as dt
import json
import subprocess
import sys
import unittest
from decimal import Decimal
from pathlib import Path
from unittest import mock


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import sync_lark_meter_hourly as meter


UTC = dt.timezone.utc


def completed_process(returncode=0, stdout="", stderr=""):
    return subprocess.CompletedProcess(
        args=["lark-cli"],
        returncode=returncode,
        stdout=stdout,
        stderr=stderr,
    )


class MeterAggregationTests(unittest.TestCase):
    def test_filters_errors_invalid_power_and_uses_nearest_sample(self):
        start = dt.datetime(2026, 12, 21, 8, tzinfo=UTC)
        end = dt.datetime(2026, 12, 21, 9, tzinfo=UTC)
        raw_rows = [
            {
                "site_id": "Blossom01",
                "container_name": "C01",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:00:00+00:00",
                "total_active_power": 100.4,
                "has_error": False,
            },
            {
                "site_id": "Blossom01",
                "container_name": "C01",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:20:00+00:00",
                "total_active_power": 999,
                "has_error": False,
            },
            {
                "site_id": "Blossom01",
                "container_name": "2",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:00:00+00:00",
                "total_active_power": 300.4,
                "has_error": False,
            },
            {
                "site_id": "Blossom01",
                "container_name": "C02",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:15:00+00:00",
                "total_active_power": 500,
                "has_error": False,
            },
            {
                "site_id": "May01",
                "container_name": "C01",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:00:00+00:00",
                "total_active_power": 5.5,
                "has_error": False,
            },
            {
                "site_id": "Blossom01",
                "container_name": "C03",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:00:00+00:00",
                "total_active_power": 99999,
                "has_error": True,
            },
            {
                "site_id": "Blossom01",
                "container_name": "C04",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:00:00+00:00",
                "total_active_power": None,
                "has_error": False,
            },
            {
                "site_id": "Blossom01",
                "container_name": "C05",
                "hour_bucket": "2026-12-21T08:00:00+00:00",
                "recorded_at": "2026-12-21T08:00:00+00:00",
                "total_active_power": -1,
                "has_error": False,
            },
            {
                "site_id": "Blossom01",
                "container_name": "C06",
                "hour_bucket": "2026-12-21T07:00:00+00:00",
                "recorded_at": "2026-12-21T07:00:00+00:00",
                "total_active_power": 10,
                "has_error": False,
            },
        ]

        rows, stats = meter.aggregate_meter_rows(raw_rows, start, end)

        by_site = {row["site"]: row for row in rows}
        self.assertEqual(401, by_site["Blossom01"]["power"])
        self.assertEqual(6, by_site["May01"]["power"])
        self.assertEqual(
            "2026-12-21T08:00:00Z",
            by_site["Blossom01"]["timestamp"],
        )
        self.assertEqual(1, stats["error_rows"])
        self.assertEqual(2, stats["invalid_power_rows"])
        self.assertEqual(1, stats["ignored_out_of_range"])
        self.assertEqual(3, stats["deduplicated_rows"])

    def test_utc_window_does_not_shift_to_beijing_time(self):
        now = dt.datetime(2026, 12, 21, 8, 15, tzinfo=UTC)
        start, end_exclusive = meter.hour_window(now, 2)

        self.assertEqual(dt.datetime(2026, 12, 21, 7, tzinfo=UTC), start)
        self.assertEqual(
            dt.datetime(2026, 12, 21, 9, tzinfo=UTC),
            end_exclusive,
        )
        self.assertEqual(
            "2026-12-21T08:00:00Z",
            meter.utc_timestamp(end_exclusive - dt.timedelta(hours=1)),
        )


class TargetRecordTests(unittest.TestCase):
    def test_preserves_blank_placeholder_and_reads_utc_time(self):
        items = [
            {
                "record_id": "rec-placeholder",
                "fields": {
                    meter.TIME_FIELD_ID: None,
                    meter.SITE_FIELD_ID: [],
                    meter.POWER_FIELD_ID: None,
                },
            },
            {
                "record_id": "rec-existing",
                "fields": {
                    meter.TIME_FIELD_ID: "2026-12-21T08:00:00Z",
                    meter.SITE_FIELD_ID: ["Blossom01"],
                    meter.POWER_FIELD_ID: 9473,
                },
            },
        ]

        existing, placeholders = meter.target_existing_records(items)

        self.assertEqual(["rec-placeholder"], placeholders)
        key = ("2026-12-21T08:00:00Z", "blossom01")
        self.assertEqual("rec-existing", existing[key]["record_id"])
        self.assertEqual(Decimal("9473"), existing[key]["power"])

    def test_rejects_duplicate_target_keys(self):
        fields = {
            meter.TIME_FIELD_ID: "2026-12-21 08:00 UTC",
            meter.SITE_FIELD_ID: ["May01"],
            meter.POWER_FIELD_ID: 100,
        }
        items = [
            {"record_id": "rec-a", "fields": dict(fields)},
            {"record_id": "rec-b", "fields": dict(fields)},
        ]

        with self.assertRaisesRegex(ValueError, "Duplicate Lark meter row"):
            meter.target_existing_records(items)

    def test_idempotent_plan_updates_changed_rows_and_creates_missing(self):
        existing = {
            ("2026-12-21T08:00:00Z", "blossom01"): {
                "record_id": "rec-same",
                "site": "Blossom01",
                "power": Decimal("100"),
            },
            ("2026-12-21T08:00:00Z", "may01"): {
                "record_id": "rec-change",
                "site": "May01",
                "power": Decimal("200"),
            },
        }
        rows = [
            {
                "timestamp": "2026-12-21T08:00:00Z",
                "bucket": dt.datetime(2026, 12, 21, 8, tzinfo=UTC),
                "site": "Blossom01",
                "power": 100,
            },
            {
                "timestamp": "2026-12-21T08:00:00Z",
                "bucket": dt.datetime(2026, 12, 21, 8, tzinfo=UTC),
                "site": "May01",
                "power": 201,
            },
            {
                "timestamp": "2026-12-21T08:00:00Z",
                "bucket": dt.datetime(2026, 12, 21, 8, tzinfo=UTC),
                "site": "Nimrod01",
                "power": 300,
            },
        ]

        creates, updates, unchanged = meter.build_write_plan(existing, rows)

        self.assertEqual(1, unchanged)
        self.assertIn("rec-change", updates)
        self.assertEqual(201, updates["rec-change"][meter.POWER_FIELD_ID])
        self.assertEqual(1, len(creates))
        self.assertEqual(
            ["Nimrod01"],
            creates[0][meter.SITE_FIELD_ID],
        )

    def test_batch_write_uses_field_ids_and_utc_literal(self):
        with mock.patch.object(
            meter.subprocess,
            "run",
            return_value=completed_process(
                stdout=json.dumps({"ok": True})
            ),
        ) as run:
            meter.run_lark_batch_write(
                ["lark-cli"],
                "miner-dashboard",
                "base-token",
                "table-id",
                "+record-batch-create",
                {
                    "create_records": [{
                        meter.TIME_FIELD_ID: "2026-12-21T08:00:00Z",
                        meter.SITE_FIELD_ID: ["Blossom01"],
                        meter.POWER_FIELD_ID: 9473,
                    }]
                },
                1,
                0,
            )

        arguments = run.call_args[0][0]
        json_index = arguments.index("--json") + 1
        payload = json.loads(arguments[json_index])
        record = payload["create_records"][0]
        self.assertEqual("2026-12-21T08:00:00Z", record[meter.TIME_FIELD_ID])
        self.assertEqual(["Blossom01"], record[meter.SITE_FIELD_ID])
        self.assertEqual(9473, record[meter.POWER_FIELD_ID])


if __name__ == "__main__":
    unittest.main()
