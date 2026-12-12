#!/usr/bin/env python3
"""Tabhaze installer for Firefox on Linux, macOS and Windows.

Detects the OS, downloads Xray-core, installs the native messaging host and
registers it for Firefox. Needs only Python 3.10+ and network access.

    python3 install.py          # Linux / macOS
    python install.py           # Windows
"""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

APP = "tabhaze"
EXT_ID = "tabhaze@tabhaze.local"
ROOT = Path(__file__).resolve().parent
HOST_SRC = ROOT / "host"

IS_WINDOWS = sys.platform == "win32"
IS_MACOS = sys.platform == "darwin"


def say(message: str) -> None:
    print(f"\033[1;32m==>\033[0m {message}" if not IS_WINDOWS else f"==> {message}")


def die(message: str) -> None:
    print(f"\033[1;31m[x]\033[0m {message}" if not IS_WINDOWS else f"[x] {message}", file=sys.stderr)
    raise SystemExit(1)


def data_dir() -> Path:
    if IS_WINDOWS:
        return Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / "Tabhaze"
    if IS_MACOS:
        return Path.home() / "Library" / "Application Support" / "Tabhaze"
    return Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / APP


def xray_asset() -> str:
    machine = (platform.machine() or "").lower()
    arm = machine in {"arm64", "aarch64"}
    if IS_WINDOWS:
        return "Xray-windows-arm64-v8a.zip" if arm else "Xray-windows-64.zip"
    if IS_MACOS:
        return "Xray-macos-arm64-v8a.zip" if arm else "Xray-macos-64.zip"
    return "Xray-linux-arm64-v8a.zip" if arm else "Xray-linux-64.zip"


def download(url: str, target: Path) -> None:
    say(f"Скачиваю {url.rsplit('/', 1)[-1]}…")
    request = urllib.request.Request(url, headers={"User-Agent": "tabhaze-installer/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=120) as response, open(target, "wb") as out:
            shutil.copyfileobj(response, out)
        return
    except Exception as exc:  # noqa: BLE001 - fall back to curl
        curl = shutil.which("curl.exe" if IS_WINDOWS else "curl")
        if not curl:
            die(f"не удалось скачать Xray: {exc}")
        say("urllib не смог, пробую curl…")
        result = subprocess.run([curl, "-fsSL", "--max-time", "240", "-o", str(target), url])
        if result.returncode != 0:
            die("не удалось скачать Xray (проверьте интернет)")


def install_xray(target: Path, force: bool = False) -> None:
    if target.exists() and not force:
        say(f"Xray уже установлен: {target}")
        return
    asset = xray_asset()
    url = f"https://github.com/XTLS/Xray-core/releases/latest/download/{asset}"
    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / "xray.zip"
        download(url, archive)
        with zipfile.ZipFile(archive) as bundle:
            member = next(
                name for name in bundle.namelist() if Path(name).name in {"xray", "xray.exe"}
            )
            target.write_bytes(bundle.read(member))
        target.chmod(0o755)
    say(f"Xray установлен: {target}")


def copy_host(dest: Path) -> None:
    say("Копирую native host…")
    dest.mkdir(parents=True, exist_ok=True)
    for name in ("links.py", "core.py", "hostenv.py", "tabhaze_host.py"):
        shutil.copy2(HOST_SRC / name, dest / name)


def write_launcher(data: Path) -> Path:
    if IS_WINDOWS:
        launcher = data / "tabhaze-host.bat"
        python = shutil.which("python") or "python"
        content = f'@echo off\r\n"{python}" -u "{data / "host" / "tabhaze_host.py"}" %*\r\n'
        launcher.write_text(content, encoding="ascii")
        return launcher

    launcher = data / "tabhaze-host"
    launcher.write_text(
        f'#!/bin/sh\nexec python3 "{data / "host" / "tabhaze_host.py"}" "$@"\n', encoding="utf-8"
    )
    launcher.chmod(0o755)
    return launcher


def firefox_manifest_dirs() -> list[Path]:
    if IS_WINDOWS:
        return []
    if IS_MACOS:
        return [Path.home() / "Library" / "Application Support" / "Mozilla" / "NativeMessagingHosts"]
    dirs = [Path.home() / ".mozilla" / "native-messaging-hosts"]
    flatpak = Path.home() / ".var" / "app" / "org.mozilla.firefox"
    if flatpak.is_dir():
        dirs.append(flatpak / ".mozilla" / "native-messaging-hosts")
    snap = Path.home() / "snap" / "firefox"
    if snap.is_dir():
        dirs.append(snap / "common" / ".mozilla" / "native-messaging-hosts")
    return dirs


def register_firefox(launcher: Path, data: Path) -> None:
    manifest = {
        "name": APP,
        "description": "Tabhaze native host (Xray-core)",
        "path": str(launcher),
        "type": "stdio",
        "allowed_extensions": [EXT_ID],
    }

    if IS_WINDOWS:
        manifest_path = data / "tabhaze.json"
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        import winreg

        key_path = rf"Software\Mozilla\NativeMessagingHosts\{APP}"
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key_path) as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, str(manifest_path))
        say(f"Реестр: HKCU\\{key_path}")
        return

    for directory in firefox_manifest_dirs():
        directory.mkdir(parents=True, exist_ok=True)
        (directory / f"{APP}.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        say(f"Манифест: {directory / f'{APP}.json'}")


def main() -> int:
    if sys.version_info < (3, 10):
        die("нужен Python 3.10 или новее")

    data = data_dir()
    say(f"Система: {platform.system()} {platform.machine()}, каталог: {data}")
    data.mkdir(parents=True, exist_ok=True)

    for name in ("links.py", "core.py", "hostenv.py", "tabhaze_host.py"):
        if not (HOST_SRC / name).is_file():
            die(f"не найден {HOST_SRC / name} — запускайте установщик из папки проекта")

    install_xray(data / ("xray.exe" if IS_WINDOWS else "xray"), force="--force" in sys.argv)
    copy_host(data / "host")
    launcher = write_launcher(data)
    register_firefox(launcher, data)

    say("Готово.")
    print(
        "\nДальше:\n"
        "  1. Firefox → about:debugging#/runtime/this-firefox\n"
        "  2. «Загрузить временное дополнение…» → extension/manifest.json\n"
        "  3. Иконка Tabhaze → Настройки → вставьте ссылку на подписку\n"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
