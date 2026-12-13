import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402


class AutostartTest(unittest.TestCase):
    def test_enable_and_disable(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = {"HOME": tmp, "XDG_CONFIG_HOME": str(Path(tmp) / ".config"), "APPDATA": str(Path(tmp) / "AppData")}
            with mock.patch.dict(os.environ, env):
                path = tabhaze_host.autostart_path()
                self.assertTrue(str(path).startswith(tmp))

                enabled = tabhaze_host.set_autostart(True)
                self.assertTrue(enabled["enabled"])
                self.assertTrue(path.exists())
                self.assertIn("--autostart", path.read_text(encoding="utf-8", errors="replace"))
                self.assertTrue(tabhaze_host.autostart_status()["enabled"])

                disabled = tabhaze_host.set_autostart(False)
                self.assertFalse(disabled["enabled"])
                self.assertFalse(path.exists())


if __name__ == "__main__":
    unittest.main()
