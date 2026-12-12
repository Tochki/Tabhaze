import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import hostenv  # noqa: E402


class PathsTest(unittest.TestCase):
    def test_data_dir_is_path(self):
        self.assertIsInstance(hostenv.data_dir(), Path)

    def test_env_override(self):
        old = os.environ.get("TABHAZE_DATA_DIR")
        os.environ["TABHAZE_DATA_DIR"] = "/tmp/tabhaze-test"
        try:
            self.assertEqual(str(hostenv.data_dir()), "/tmp/tabhaze-test")
        finally:
            if old is None:
                os.environ.pop("TABHAZE_DATA_DIR", None)
            else:
                os.environ["TABHAZE_DATA_DIR"] = old


class AssetTest(unittest.TestCase):
    def test_asset_name_matches_platform(self):
        asset = hostenv.xray_asset()
        self.assertTrue(asset.startswith("Xray-"))
        self.assertTrue(asset.endswith(".zip"))
        if hostenv.IS_WINDOWS:
            self.assertIn("windows", asset)
        elif hostenv.IS_MACOS:
            self.assertIn("macos", asset)
        else:
            self.assertIn("linux", asset)

    def test_binary_name(self):
        expected = "xray.exe" if hostenv.IS_WINDOWS else "xray"
        self.assertEqual(hostenv.binary_name(), expected)


class SimulatedPlatformTest(unittest.TestCase):
    def setUp(self):
        self.saved = (hostenv.IS_WINDOWS, hostenv.IS_MACOS, hostenv.IS_LINUX)

    def tearDown(self):
        hostenv.IS_WINDOWS, hostenv.IS_MACOS, hostenv.IS_LINUX = self.saved

    def test_windows_asset(self):
        hostenv.IS_WINDOWS, hostenv.IS_MACOS, hostenv.IS_LINUX = True, False, False
        os.environ["PROCESSOR_ARCHITECTURE"] = "AMD64"
        self.assertEqual(hostenv.xray_asset(), "Xray-windows-64.zip")
        os.environ["PROCESSOR_ARCHITECTURE"] = "ARM64"
        self.assertEqual(hostenv.xray_asset(), "Xray-windows-arm64-v8a.zip")

    def test_macos_asset(self):
        hostenv.IS_WINDOWS, hostenv.IS_MACOS, hostenv.IS_LINUX = False, True, False
        self.assertEqual(hostenv.xray_asset(), "Xray-macos-arm64-v8a.zip"
                         if "arm" in os.uname().machine.lower() or "aarch" in os.uname().machine.lower()
                         else "Xray-macos-64.zip")

    def test_windows_popen_kwargs(self):
        hostenv.IS_WINDOWS = True
        self.assertIn("creationflags", hostenv.popen_kwargs())

    def test_windows_data_dir_uses_localappdata(self):
        hostenv.IS_WINDOWS, hostenv.IS_MACOS, hostenv.IS_LINUX = True, False, False
        old = os.environ.get("LOCALAPPDATA")
        os.environ["LOCALAPPDATA"] = "/tmp/win-local"
        try:
            self.assertEqual(str(hostenv.data_dir()), str(Path("/tmp/win-local") / "TabVPN"))
        finally:
            if old is None:
                os.environ.pop("LOCALAPPDATA", None)
            else:
                os.environ["LOCALAPPDATA"] = old


class ProcessTest(unittest.TestCase):
    def test_own_pid_is_alive(self):
        self.assertTrue(hostenv.pid_alive(os.getpid()))

    def test_bogus_pid_is_dead(self):
        self.assertFalse(hostenv.pid_alive(2**31 - 1))

    def test_popen_kwargs(self):
        kwargs = hostenv.popen_kwargs()
        if hostenv.IS_WINDOWS:
            self.assertIn("creationflags", kwargs)
        else:
            self.assertTrue(kwargs["start_new_session"])


class InterfaceTest(unittest.TestCase):
    def test_local_ipv4_shape(self):
        ip = hostenv.local_ipv4()
        if ip is not None:
            self.assertEqual(ip.count("."), 3)


if __name__ == "__main__":
    unittest.main()
