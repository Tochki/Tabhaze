import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402


class VersionTest(unittest.TestCase):
    def test_version_tuple(self):
        self.assertEqual(tabhaze_host.version_tuple("Xray 26.11.9 (Xray, Penetrates Everything.)"), (26, 11, 9))
        self.assertEqual(tabhaze_host.version_tuple("v25.3.6"), (25, 3, 6))
        self.assertEqual(tabhaze_host.version_tuple("unknown"), (0, 0, 0))

    def test_digest_from_api(self):
        info = {"digest": "sha256:" + "a" * 64}
        self.assertEqual(tabhaze_host._expected_digest(info), "a" * 64)

    def test_no_digest_means_empty(self):
        self.assertEqual(tabhaze_host._expected_digest({"digest": ""}), "")


if __name__ == "__main__":
    unittest.main()
