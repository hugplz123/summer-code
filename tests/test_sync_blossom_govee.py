import datetime as dt
import unittest
from unittest.mock import patch

import sync_blossom_govee as govee


class BlossomGoveeTests(unittest.TestCase):
    def test_normalizes_warehouse_names(self):
        self.assertEqual(govee.normalize_warehouse("C1"), "C01")
        self.assertEqual(govee.normalize_warehouse("c009"), "C09")
        self.assertIsNone(govee.normalize_warehouse("Blossom C10"))

    def test_converts_fahrenheit_to_celsius(self):
        self.assertEqual(govee.temperature_celsius(50, ""), 10.0)
        self.assertEqual(govee.temperature_celsius(50, "F"), 10.0)
        self.assertEqual(govee.temperature_celsius(10, "C"), 10.0)

    def test_prepare_database_rows_preserves_offline_values_as_null(self):
        rows = [
            {
                "weather_data_time_utc": "2026-12-15T10:00:00Z",
                "site_name": "Blossom01",
                "site_temperature_c": 17.4,
                "site_humidity_percent": 62.1,
                "sampled_at_utc": "2026-12-15T10:42:19Z",
                "container_no": "C01",
                "container_temperature_c": None,
                "container_humidity_percent": None,
                "govee_device_name": "C1",
                "govee_device_id": "device-1",
                "govee_sku": "H5179",
            }
        ]

        prepared = govee.prepare_database_rows(rows)

        self.assertEqual(prepared[0][0], dt.datetime(2026, 12, 15, 10, 0))
        self.assertEqual(prepared[0][4], dt.datetime(2026, 12, 15, 10, 42, 19))
        self.assertIsNone(prepared[0][6])
        self.assertIsNone(prepared[0][7])

    def test_collect_readings_marks_offline_device_without_values(self):
        devices = [
            {"deviceName": "C1", "device": "device-1", "sku": "H5179"},
            {"deviceName": "C3", "device": "device-3", "sku": "H5179"},
        ]
        states = {
            "device-1": {
                "online": True,
                "temperature": 58.1,
                "temperature_unit": "F",
                "humidity": 61.2,
            },
            "device-3": {
                "online": False,
                "temperature": 59.0,
                "temperature_unit": "F",
                "humidity": 60.0,
            },
        }

        with patch.object(govee, "fetch_devices", return_value=devices):
            with patch.object(
                govee,
                "fetch_device_state",
                side_effect=lambda _key, device, _timeout: states[device["device"]],
            ):
                readings, errors = govee.collect_readings(
                    "unused",
                    timeout=1,
                    sampled_at=dt.datetime(
                        2026,
                        12,
                        15,
                        10,
                        42,
                        tzinfo=dt.timezone.utc,
                    ),
                )

        self.assertEqual([row["container_no"] for row in readings], ["C01", "C03"])
        self.assertEqual(readings[0]["container_temperature_c"], 14.5)
        self.assertIsNone(readings[1]["container_temperature_c"])
        self.assertIsNone(readings[1]["container_humidity_percent"])
        self.assertEqual(errors, ["C3: offline"])


if __name__ == "__main__":
    unittest.main()
