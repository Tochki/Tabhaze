import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402


class MaskSecretsTest(unittest.TestCase):
    def test_token_is_hidden(self):
        text = "curl: (28) https://panel.example/sub/SUPERSECRETTOKEN timed out"
        masked = tabhaze_host.mask_secrets(text)
        self.assertIn("https://panel.example/", masked)
        self.assertNotIn("SUPERSECRETTOKEN", masked)

    def test_credentials_are_hidden(self):
        text = "failed https://user:password@panel.example/sub/abc"
        masked = tabhaze_host.mask_secrets(text)
        self.assertNotIn("password", masked)
        self.assertNotIn("user:", masked)
        self.assertIn("panel.example", masked)

    def test_plain_text_untouched(self):
        self.assertEqual(tabhaze_host.mask_secrets("timeout"), "timeout")


if __name__ == "__main__":
    unittest.main()
