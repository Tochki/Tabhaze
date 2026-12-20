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



class ChromeRegistrationTest(unittest.TestCase):
    def test_registers_manifest_for_detected_browser(self):
        import os
        from unittest import mock

        with tempfile.TemporaryDirectory() as tmp:
            config = Path(tmp) / "config"
            browser_dir = config / "google-chrome"
            browser_dir.mkdir(parents=True)
            env = {"HOME": tmp, "XDG_CONFIG_HOME": str(config)}
            with mock.patch.dict(os.environ, env), mock.patch.object(
                install, "IS_WINDOWS", False
            ), mock.patch.object(install, "IS_MACOS", False):
                install.register_chrome(Path("/tmp/launcher"), Path(tmp) / "data")
                target = browser_dir / "NativeMessagingHosts" / "tabhaze.json"
                self.assertTrue(target.exists())
                import json

                data = json.loads(target.read_text())
                self.assertIn("chrome-extension://", data["allowed_origins"][0])
                self.assertEqual(data["type"], "stdio")

    def test_origins_have_default(self):
        self.assertTrue(install.chrome_origins())

    def test_windows_launcher_uses_current_python(self):
        from unittest import mock

        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(
            install, "IS_WINDOWS", True
        ):
            data = Path(tmp)
            (data / "host").mkdir()
            launcher = install.write_launcher(data)
            content = launcher.read_text(encoding="utf-8")
            self.assertIn(sys.executable, content)
            self.assertIn("tabhaze_host.py", content)

    def test_batch_entrypoints_exist(self):
        root = Path(__file__).resolve().parents[2]
        self.assertIn("install.py", (root / "install.bat").read_text(encoding="utf-8"))
        self.assertIn("install_gui.py", (root / "install-gui.bat").read_text(encoding="utf-8"))
        self.assertIn("uninstall.ps1", (root / "uninstall.bat").read_text(encoding="utf-8"))

    def test_say_survives_non_utf8_stdout(self):
        import contextlib
        import io

        buffer = io.BytesIO()
        stream = io.TextIOWrapper(buffer, encoding="cp1252", errors="strict")
        with contextlib.redirect_stdout(stream):
            install.say("Привет, мир")
        stream.flush()
        self.assertTrue(buffer.getvalue())


if __name__ == "__main__":
    unittest.main()
