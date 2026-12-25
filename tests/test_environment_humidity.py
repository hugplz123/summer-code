import sys
import unittest
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from build_dashboard import attach_environment_humidity
from sync_environment_humidity import canonical_site, normalize_warehouse


def warehouse(
    site_id,
    site_name,
    warehouse_id,
    warehouse_name,
    **extra,
):
    return {
        "data_center_id": site_id,
        "data_center_name": site_name,
        "warehouse_id": warehouse_id,
        "warehouse_name": warehouse_name,
        "theoretical_power_kw": None,
        **extra,
    }


def environment_record(
    site,
    hour,
    temperature_c,
    humidity_percent,
    warehouse_name=None,
):
    record = {
        "site": site,
        "hour": hour,
        "temperature_c": temperature_c,
        "humidity_percent": humidity_percent,
        "sampled_at": f"{hour}:00Z",
    }
    if warehouse_name is not None:
        record["warehouse_name"] = warehouse_name
    return record


class EnvironmentHumidityTests(unittest.TestCase):
    def test_blossom02_weather_reuses_blossom01(self):
        hour = 2026121508
        warehouses = {
            ("site-b1", "b2c01"): warehouse(
                "site-b1",
                "Blossom01",
                "b2c01",
                "B2C01",
                temporary_site_name="Blossom01",
                actual_site_name="Blossom02",
            ),
        }
        rows_by_date = defaultdict(list)
        snapshot = {
            "schema_version": "1.0",
            "site_records": [
                environment_record("Blossom01", hour, 10.0, 55.0),
                environment_record("Blossom02", hour, 12.0, 50.0),
            ],
            "container_records": [],
        }

        attach_environment_humidity(warehouses, rows_by_date, snapshot)

        row = rows_by_date["20261215"][0]
        self.assertEqual(row["site_environment_temperature_c"], 10.0)
        self.assertEqual(row["site_environment_humidity_percent"], 55.0)
        self.assertTrue(row["site_environment_data_available"])

    def test_blossom02_reuses_weather_without_matching_blossom01_c01(self):
        hour = 2026121508
        warehouses = {
            ("site-b1", "b2c01"): warehouse(
                "site-b1",
                "Blossom01",
                "b2c01",
                "B2C01",
                temporary_site_name="Blossom01",
                actual_site_name="Blossom02",
            ),
            ("site-b1", "c01"): warehouse(
                "site-b1",
                "Blossom01",
                "c01",
                "C01",
            ),
        }
        rows_by_date = defaultdict(list)
        snapshot = {
            "schema_version": "1.0",
            "site_records": [
                environment_record("Blossom01", hour, 10.0, 55.0),
            ],
            "container_records": [
                environment_record(
                    "Blossom01", hour, 20.0, 60.0, "C01"
                ),
            ],
        }

        metadata = attach_environment_humidity(
            warehouses, rows_by_date, snapshot
        )
        rows = {
            row["warehouse_name"]: row
            for row in rows_by_date["20261215"]
        }

        self.assertEqual(
            rows["B2C01"]["site_environment_temperature_c"], 10.0
        )
        self.assertIsNone(
            rows["B2C01"]["container_environment_temperature_c"]
        )
        self.assertEqual(
            rows["C01"]["container_environment_temperature_c"], 20.0
        )
        self.assertEqual(metadata["unmatched_container_records"], 0)

    def test_sync_normalizes_blossom02_site_and_b2c_warehouse(self):
        self.assertEqual(canonical_site("blossom_02"), "Blossom02")
        self.assertEqual(normalize_warehouse("B2C1"), "B2C01")
        self.assertEqual(normalize_warehouse("b2c009"), "B2C09")


if __name__ == "__main__":
    unittest.main()
