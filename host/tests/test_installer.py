import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import install  # noqa: E402


class InstallerTest(unittest.TestCase):
    def test_sha256_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "file.bin"
            path.write_bytes(b"tabhaze")
            digest = install.sha256_file(path)
        import hashlib

        self.assertEqual(len(digest), 64)
        self.assertEqual(digest, hashlib.sha256(b"tabhaze").hexdigest())

    def test_asset_name_platform(self):
        self.assertTrue(install.xray_asset().startswith("Xray-"))


if __name__ == "__main__":
    unittest.main()
