"""Site-level warehouse rules shared by export and dashboard builds."""

# Blossom02 has not been onboarded yet, so B2C01 is temporarily published
# under Blossom01, where its source records currently live. Keep the real
# site in metadata so it can be migrated without guessing later.
TEMPORARY_WAREHOUSE_SITE_ASSIGNMENTS = {
    ("blossom01", "B2C01"): {
        "temporary_site": "Blossom01",
        "actual_site": "Blossom02",
    },
}


def temporary_site_assignment(site_name, warehouse_name):
    """Return temporary/actual site metadata for a temporarily hosted box."""
    key = (
        str(site_name or "").strip().casefold(),
        str(warehouse_name or "").strip().upper(),
    )
    assignment = TEMPORARY_WAREHOUSE_SITE_ASSIGNMENTS.get(key)
    return dict(assignment) if assignment else None


def is_temporarily_assigned_warehouse(site_name, warehouse_name):
    return temporary_site_assignment(site_name, warehouse_name) is not None
