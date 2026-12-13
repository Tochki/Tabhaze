import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402

LINK = (
    "vless://cab8f496-76f3-41c3-a0e4-ccecc02f9973@fAranGiligi.89028.0914.567.901ttit.SaVFasF.Ir:41432"
    "?security=none&encryption=none&headerType=none&type=tcp#VLESS%20FI"
)


class AddKeysTest(unittest.TestCase):
    def test_single_plain_vless_link(self):
        result = tabhaze_host.add_keys(LINK)
        self.assertTrue(result["ok"])
        self.assertEqual(len(result["profiles"]), 1)
        profile = result["profiles"][0]
        self.assertEqual(profile["name"], "VLESS FI")
        self.assertEqual(profile["outbound"]["protocol"], "vless")
        self.assertEqual(profile["outbound"]["streamSettings"]["security"], "none")
        self.assertEqual(profile["outbound"]["streamSettings"]["network"], "tcp")

    def test_multiple_links_and_bad_lines(self):
        text = f"{LINK}\nnot-a-link\nvless://00000000-0000-0000-0000-000000000001@example.org:443?type=tcp#Second"
        result = tabhaze_host.add_keys(text)
        self.assertTrue(result["ok"])
        self.assertEqual(len(result["profiles"]), 2)
        self.assertEqual(len(result["errors"]), 1)

    def test_empty_input(self):
        result = tabhaze_host.add_keys("  \n ")
        self.assertFalse(result["ok"])


if __name__ == "__main__":
    unittest.main()
