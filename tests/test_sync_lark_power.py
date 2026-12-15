import json
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import sync_lark_power


def completed_process(returncode=0, stdout="", stderr=""):
    return subprocess.CompletedProcess(
        args=["lark-cli"],
        returncode=returncode,
        stdout=stdout,
        stderr=stderr,
    )


def valid_auth_payload():
    return {
        "identities": {
            "user": {
                "status": "ready",
                "tokenStatus": "valid",
            }
        }
    }


class UserAuthPreflightTests(unittest.TestCase):
    def run_preflight(self, processes, retries=3):
        with mock.patch.object(
            sync_lark_power.subprocess,
            "run",
            side_effect=processes,
        ) as run, mock.patch.object(
            sync_lark_power.time,
            "sleep",
        ) as sleep:
            payload = sync_lark_power.ensure_user_auth(
                ["lark-cli"],
                "miner-dashboard",
                retries,
                30,
                4,
                300,
            )
        return payload, run, sleep

    def test_retries_oauth_429_then_succeeds(self):
        payload, run, sleep = self.run_preflight([
            completed_process(
                returncode=1,
                stdout=json.dumps({
                    "ok": False,
                    "error": {
                        "code": 429,
                        "message": "too many requests",
                    },
                }),
            ),
            completed_process(stdout=json.dumps(valid_auth_payload())),
        ])

        self.assertEqual("valid", sync_lark_power.user_auth_state(payload)[1])
        self.assertEqual(2, run.call_count)
        self.assertEqual(1, sleep.call_count)
        delay = sleep.call_args[0][0]
        self.assertGreaterEqual(delay, 30)
        self.assertLessEqual(delay, 33)

    def test_retries_token_refresh_rate_limit_text_then_succeeds(self):
        payload, run, sleep = self.run_preflight([
            completed_process(
                returncode=1,
                stderr="token refresh request failed: HTTP 429",
            ),
            completed_process(stdout=json.dumps(valid_auth_payload())),
        ])

        self.assertEqual("valid", sync_lark_power.user_auth_state(payload)[1])
        self.assertEqual(2, run.call_count)
        self.assertEqual(1, sleep.call_count)

    def test_reads_structured_errors_from_stderr(self):
        process = completed_process(
            returncode=1,
            stderr=json.dumps({
                "ok": False,
                "error": {
                    "type": "config",
                    "subtype": "not_configured",
                    "message": "Lark profile is not configured",
                },
            }),
        )

        with mock.patch.object(
            sync_lark_power.subprocess,
            "run",
            return_value=process,
        ) as run, mock.patch.object(
            sync_lark_power.time,
            "sleep",
        ) as sleep, self.assertRaisesRegex(
            RuntimeError,
            "Re-authorize profile",
        ):
            sync_lark_power.ensure_user_auth(
                ["lark-cli"],
                "miner-dashboard",
                3,
                0,
                1,
                0,
            )

        self.assertEqual(1, run.call_count)
        sleep.assert_not_called()

    def test_missing_token_fails_without_retry(self):
        process = completed_process(
            returncode=1,
            stdout=json.dumps({
                "ok": False,
                "error": {
                    "code": "token_missing",
                    "message": "No user token is available",
                },
            }),
        )

        with mock.patch.object(
            sync_lark_power.subprocess,
            "run",
            return_value=process,
        ) as run, mock.patch.object(
            sync_lark_power.time,
            "sleep",
        ) as sleep, self.assertRaisesRegex(
            RuntimeError,
            "Re-authorize profile",
        ):
            sync_lark_power.ensure_user_auth(
                ["lark-cli"],
                "miner-dashboard",
                3,
                0,
                1,
                0,
            )

        self.assertEqual(1, run.call_count)
        sleep.assert_not_called()

    def test_rate_limit_fails_after_budget_is_exhausted(self):
        process = completed_process(
            returncode=1,
            stderr="HTTP 429 too many requests",
        )

        with mock.patch.object(
            sync_lark_power.subprocess,
            "run",
            return_value=process,
        ) as run, mock.patch.object(
            sync_lark_power.time,
            "sleep",
        ), self.assertRaisesRegex(
            RuntimeError,
            "temporarily unavailable",
        ):
            sync_lark_power.ensure_user_auth(
                ["lark-cli"],
                "miner-dashboard",
                2,
                0,
                1,
                0,
            )

        self.assertEqual(3, run.call_count)


if __name__ == "__main__":
    unittest.main()
