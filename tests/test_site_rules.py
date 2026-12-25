import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from site_rules import (
    is_temporarily_assigned_warehouse,
    temporary_site_assignment,
)


class SiteRuleTests(unittest.TestCase):
    def test_blossom02_container_is_temporarily_hosted_by_blossom01(self):
        self.assertEqual(
            {
                "temporary_site": "Blossom01",
                "actual_site": "Blossom02",
            },
            temporary_site_assignment("Blossom01", "B2C01"),
        )
        self.assertTrue(
            is_temporarily_assigned_warehouse(" blossom01 ", "b2c01")
        )

    def test_official_blossom01_containers_are_not_reassigned(self):
        self.assertFalse(
            is_temporarily_assigned_warehouse("Blossom01", "C01")
        )
        self.assertFalse(
            is_temporarily_assigned_warehouse("Blossom01", "C10")
        )

    def test_other_sites_are_not_affected(self):
        self.assertFalse(
            is_temporarily_assigned_warehouse("Nimrod01", "B2C01")
        )


if __name__ == "__main__":
    unittest.main()
