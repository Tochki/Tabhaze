import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402


class ParseTimingTest(unittest.TestCase):
    def test_parses_last_line(self):
        output = "\n204 0.123456 0.234567\n"
        self.assertEqual(tabhaze_host.parse_curl_timing(output), (204, 0.123456, 0.234567))

    def test_ignores_junk(self):
        self.assertIsNone(tabhaze_host.parse_curl_timing("curl: (28) timeout"))
        self.assertIsNone(tabhaze_host.parse_curl_timing(""))

    def test_no_false_positive(self):
        self.assertIsNone(tabhaze_host.parse_curl_timing("abc def ghi"))


if __name__ == "__main__":
    unittest.main()
