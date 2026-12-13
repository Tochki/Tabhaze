import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402


class FakeCompleted:
    def __init__(self, returncode, stdout=b"", stderr=b""):
        self.returncode = returncode
        self.stdout = stdout
        self.stderr = stderr


def patched_env():
    return (
        mock.patch.object(tabhaze_host.env, "curl_binary", return_value="/usr/bin/curl"),
        mock.patch.object(tabhaze_host.env, "physical_interfaces", return_value=[]),
        mock.patch.object(tabhaze_host.env, "local_ipv4", return_value=None),
    )


class FetchSubscriptionTest(unittest.TestCase):
    def test_success(self):
        p1, p2, p3 = patched_env()
        with p1, p2, p3, mock.patch.object(
            tabhaze_host.subprocess, "run", return_value=FakeCompleted(0, b"vless://payload")
        ):
            result = tabhaze_host.fetch_subscription("https://panel.example/sub/SECRET")
        self.assertTrue(result["ok"])
        self.assertEqual(result["body"], "vless://payload")

    def test_failure_masks_url(self):
        p1, p2, p3 = patched_env()
        stderr = b"curl: (28) https://panel.example/sub/SUPERSECRET timed out"
        with p1, p2, p3, mock.patch.object(
            tabhaze_host.subprocess, "run", return_value=FakeCompleted(28, b"", stderr)
        ), mock.patch.object(tabhaze_host.time, "sleep", return_value=None):
            result = tabhaze_host.fetch_subscription("https://panel.example/sub/SUPERSECRET")
        self.assertFalse(result["ok"])
        self.assertIn("panel.example", result["error"])
        self.assertNotIn("SUPERSECRET", result["error"])


if __name__ == "__main__":
    unittest.main()
