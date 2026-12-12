"""Platform helpers: paths, Xray asset names, process control, interfaces.

Everything OS-specific lives here so the rest of the host stays portable.
"""

from __future__ import annotations

import ctypes
import os
import re
import shutil
import socket
import subprocess
import sys
from pathlib import Path

IS_WINDOWS = sys.platform == "win32"
IS_MACOS = sys.platform == "darwin"
IS_LINUX = sys.platform.startswith("linux")

APP = "tabhaze"


# --------------------------------------------------------------------- paths

def data_dir() -> Path:
    override = os.environ.get("TABHAZE_DATA_DIR")
    if override:
        return Path(override)
    if IS_WINDOWS:
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
        return base / "Tabhaze"
    if IS_MACOS:
        return Path.home() / "Library" / "Application Support" / "Tabhaze"
    base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / APP


def state_dir() -> Path:
    override = os.environ.get("TABHAZE_STATE_DIR")
    if override:
        return Path(override)
    if IS_WINDOWS:
        return data_dir()
    if IS_MACOS:
        return Path.home() / "Library" / "Caches" / "Tabhaze"
    base = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))
    return base / APP


def xray_binary() -> str:
    override = os.environ.get("TABHAZE_XRAY")
    if override:
        return override
    local = data_dir() / ("xray.exe" if IS_WINDOWS else "xray")
    if local.is_file() and os.access(local, os.X_OK):
        return str(local)
    found = shutil.which("xray")
    if found:
        return found
    raise RuntimeError(
        "Xray-core not found. Run the installer (host/install.sh or host/install.ps1) "
        "or set TABHAZE_XRAY=/path/to/xray"
    )


def curl_binary() -> str | None:
    return shutil.which("curl.exe" if IS_WINDOWS else "curl") or shutil.which("curl")


# ------------------------------------------------------------------ processes

STILL_ACTIVE = 259
PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
PROCESS_TERMINATE = 0x0001


def pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if IS_WINDOWS:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return False
        try:
            code = ctypes.c_ulong()
            if not kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
                return False
            return code.value == STILL_ACTIVE
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def terminate(pid: int, force: bool = False) -> None:
    if not pid_alive(pid):
        return
    if IS_WINDOWS:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(PROCESS_TERMINATE, False, pid)
        if handle:
            try:
                kernel32.TerminateProcess(handle, 1)
            finally:
                kernel32.CloseHandle(handle)
        return
    import signal

    try:
        os.kill(pid, signal.SIGKILL if force else signal.SIGTERM)
    except OSError:
        pass


CREATE_BREAKAWAY_FROM_JOB = 0x01000000


def popen_kwargs(breakaway: bool = True) -> dict:
    if IS_WINDOWS:
        flags = 0
        flags |= getattr(subprocess, "DETACHED_PROCESS", 0x00000008)
        flags |= getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0x00000200)
        if breakaway:
            # Firefox puts the native host into a Job object and kills the whole
            # job when the host exits; break away so Xray survives.
            flags |= CREATE_BREAKAWAY_FROM_JOB
        return {"creationflags": flags}
    return {"start_new_session": True}


# ----------------------------------------------------------------- networking

def local_ipv4() -> str | None:
    """Source address the OS would use for the internet (works with VPN too)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(1.0)
            sock.connect(("1.1.1.1", 80))
            return sock.getsockname()[0]
    except OSError:
        return None


def physical_interfaces() -> list[str]:
    """Real uplink interfaces, tunnel devices excluded, best candidate first."""
    blocked = ("lo", "tun", "tap", "wg", "xray", "happ", "docker", "virbr", "veth", "br-")

    def allowed(name: str) -> bool:
        return bool(name) and not name.startswith(blocked) and not any(
            word in name for word in blocked
        )

    names: list[str] = []

    def add(name: str) -> None:
        if allowed(name) and name not in names:
            names.append(name)

    if IS_LINUX:
        try:
            routes = subprocess.run(
                ["ip", "-o", "route", "show", "default"], capture_output=True, text=True, timeout=5
            ).stdout
            for line in routes.splitlines():
                match = re.search(r"\bdev (\S+)", line)
                if match:
                    add(match.group(1))
            addresses = subprocess.run(
                ["ip", "-o", "-4", "addr", "show", "scope", "global"],
                capture_output=True,
                text=True,
                timeout=5,
            ).stdout
            for line in addresses.splitlines():
                match = re.match(r"\d+:\s+(\S+?)(?:@\S+)?\s", line)
                if match:
                    add(match.group(1))
        except (OSError, subprocess.TimeoutExpired):
            pass
    elif IS_MACOS:
        try:
            route = subprocess.run(
                ["route", "-n", "get", "default"], capture_output=True, text=True, timeout=5
            ).stdout
            match = re.search(r"interface:\s*(\S+)", route)
            if match:
                add(match.group(1))
        except (OSError, subprocess.TimeoutExpired):
            pass

    return names


def bindable_interface() -> str | None:
    """Interface we may pin sockets to (Linux: SO_BINDTODEVICE, no root needed).

    On macOS/Windows Xray cannot verify the binding cheaply, so the tunnel is
    left on the default route; the subscription download still tries the
    physical source address.
    """
    if not IS_LINUX:
        return None
    for interface in physical_interfaces():
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.setsockopt(socket.SOL_SOCKET, 25, f"{interface}\0".encode())
            return interface
        except OSError:
            continue
    return None


# ------------------------------------------------------------------ releases

def xray_asset() -> str:
    """Name of the Xray release asset for this OS/arch."""
    if IS_WINDOWS:
        machine = os.environ.get("PROCESSOR_ARCHITECTURE", "")
    elif hasattr(os, "uname"):
        machine = os.uname().machine
    else:
        machine = os.environ.get("PROCESSOR_ARCHITECTURE", "")
    machine = machine.lower()
    arm = machine in {"arm64", "aarch64"} or "arm64" in machine

    if IS_WINDOWS:
        return "Xray-windows-arm64-v8a.zip" if arm else "Xray-windows-64.zip"
    if IS_MACOS:
        return "Xray-macos-arm64-v8a.zip" if arm else "Xray-macos-64.zip"
    return "Xray-linux-arm64-v8a.zip" if arm else "Xray-linux-64.zip"


def binary_name() -> str:
    return "xray.exe" if IS_WINDOWS else "xray"
