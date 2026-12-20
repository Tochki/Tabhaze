#!/usr/bin/env python3
"""Установщик Tabhaze для Firefox на Linux, macOS и Windows.

Определяет ОС, скачивает Xray-core, ставит native messaging host и
регистрирует его в Firefox. Нужны только Python 3.10+ и доступ в сеть.

    python3 install.py          # Linux / macOS
    python install.py           # Windows
"""

from __future__ import annotations

import hashlib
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

for _stream in (sys.stdout, sys.stderr):
    try:
        if not _stream.isatty():
            _stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError, OSError):
        pass

def say(message: str) -> None:
    line = f"\033[1;32m==>\033[0m {message}" if not IS_WINDOWS else f"==> {message}"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode("ascii", "replace").decode("ascii"))


def die(message: str) -> None:
    line = f"\033[1;31m[x]\033[0m {message}" if not IS_WINDOWS else f"[x] {message}"
    try:
        print(line, file=sys.stderr)
    except UnicodeEncodeError:
        print(line.encode("ascii", "replace").decode("ascii"), file=sys.stderr)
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

def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()

def release_asset() -> dict:
    """Последний релиз Xray для платформы: url + sha256."""
    api = "https://api.github.com/repos/XTLS/Xray-core/releases/latest"
    request = urllib.request.Request(api, headers={"User-Agent": "tabhaze-installer/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            data = json.loads(response.read().decode("utf-8"))
    except Exception as exc:  # noqa: BLE001
        die(f"не удалось проверить релиз Xray: {exc}")

    asset_name = xray_asset()
    asset = next((item for item in data.get("assets", []) if item.get("name") == asset_name), None)
    if asset is None:
        die(f"в релизе нет {asset_name}")

    digest = str(asset.get("digest") or "")
    if digest.startswith("sha256:"):
        digest = digest.split(":", 1)[1].lower()
    else:
        digest = ""
        try:
            with urllib.request.urlopen(
                urllib.request.Request(
                    # Старые релизы публикуют рядом файл .dgst.
                    asset["browser_download_url"] + ".dgst",
                    headers={"User-Agent": "tabhaze-installer/1.0"},
                ),
                timeout=30,
            ) as response:
                text = response.read().decode("utf-8", "replace")
            import re

            match = re.search(r"SHA2-256=\s*([0-9a-fA-F]{64})", text)
            digest = match.group(1).lower() if match else ""
        except Exception:  # noqa: BLE001
            digest = ""

    if not digest:
        die("в релизе нет контрольной суммы — установка отменена")
    return {"url": asset["browser_download_url"], "sha256": digest}

def install_xray(target: Path, force: bool = False) -> None:
    if target.exists() and not force:
        say(f"Xray уже установлен: {target}")
        return

    asset = release_asset()
    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / "xray.zip"
        download(asset["url"], archive)

        actual = sha256_file(archive)
        if actual != asset["sha256"]:
            die("контрольная сумма не совпала — установка отменена")

        with zipfile.ZipFile(archive) as bundle:
            member = next(
                name for name in bundle.namelist() if Path(name).name in {"xray", "xray.exe"}
            )
            candidate = Path(tmp) / Path(member).name
            candidate.write_bytes(bundle.read(member))
            candidate.chmod(0o755)

        check = subprocess.run([str(candidate), "version"], capture_output=True, text=True)
        if check.returncode != 0:
            die("скачанный Xray не запускается — установка отменена")

        backup = target.with_suffix(target.suffix + ".backup")
        if target.exists():
            shutil.copy2(target, backup)
        try:
            shutil.copy2(candidate, target)
            target.chmod(0o755)
        except OSError as exc:
            if backup.exists():
                shutil.copy2(backup, target)
            die(f"не удалось заменить Xray (остановите его и повторите): {exc}")

    say(f"Xray установлен: {target}")

def copy_host(dest: Path) -> None:
    say("Копирую native host…")
    dest.mkdir(parents=True, exist_ok=True)
    for name in ("links.py", "core.py", "hostenv.py", "tabhaze_host.py"):
        shutil.copy2(HOST_SRC / name, dest / name)

def write_launcher(data: Path) -> Path:
    if IS_WINDOWS:
        launcher = data / "tabhaze-host.bat"
        # sys.executable — тот Python, которым запущен установщик: не зависит от PATH.
        content = (
            "@echo off\r\n"
            f'"{sys.executable}" -u "{data / "host" / "tabhaze_host.py"}" %*\r\n'
        )
        launcher.write_text(content, encoding="utf-8")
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

def chrome_origins() -> list[str]:
    path = HOST_SRC / "chrome-origins.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        origins = [str(item) for item in data.get("origins", []) if item]
    except (OSError, json.JSONDecodeError):
        origins = []
    return origins or ["chrome-extension://cpdbbijodliomjlgjpblacgepjmdkokd/"]


def chrome_manifest_dirs() -> list[Path]:
    if IS_MACOS:
        base = Path.home() / "Library" / "Application Support"
        names = ["Google/Chrome", "Chromium", "BraveSoftware/Brave-Browser", "Microsoft Edge"]
    elif IS_WINDOWS:
        return []
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
        names = ["google-chrome", "chromium", "BraveSoftware/Brave-Browser", "microsoft-edge"]
    return [base / name / "NativeMessagingHosts" for name in names if (base / name).is_dir()]


def register_chrome(launcher: Path, data: Path) -> None:
    manifest = {
        "name": APP,
        "description": "Tabhaze native host (Xray-core)",
        "path": str(launcher),
        "type": "stdio",
        "allowed_origins": chrome_origins(),
    }

    if IS_WINDOWS:
        manifest_path = data / "tabhaze-chrome.json"
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        import winreg

        for vendor in ["Google\\Chrome", "Chromium", "Microsoft\\Edge", "BraveSoftware\\Brave-Browser"]:
            key_path = rf"Software\{vendor}\NativeMessagingHosts\{APP}"
            try:
                with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key_path) as key:
                    winreg.SetValueEx(key, "", 0, winreg.REG_SZ, str(manifest_path))
            except OSError:
                continue
        say("Chrome/Chromium/Edge/Brave: реестр обновлён")
        return

    directories = chrome_manifest_dirs()
    if not directories:
        say("Chrome/Chromium не найден — установите браузер и повторите install.py")
        return
    for directory in directories:
        directory.mkdir(parents=True, exist_ok=True)
        (directory / f"{APP}.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        say(f"Chrome-манифест: {directory / f'{APP}.json'}")


def main() -> int:
    if sys.version_info < (3, 10):
        die("нужен Python 3.10 или новее")

    data = data_dir()
    say(f"Система: {platform.system()} {platform.machine()}, каталог: {data}")
    data.mkdir(parents=True, exist_ok=True)

    for name in ("links.py", "core.py", "hostenv.py", "tabhaze_host.py"):
        if not (HOST_SRC / name).is_file():
            die(f"не найден {HOST_SRC / name} — запускайте установщик из папки проекта")

    binary = data / ("xray.exe" if IS_WINDOWS else "xray")
    install_xray(binary, force="--force" in sys.argv)
    copy_host(data / "host")
    launcher = write_launcher(data)
    register_firefox(launcher, data)
    register_chrome(launcher, data)

    host_script = data / "host" / "tabhaze_host.py"
    say("Проверяю установку…")
    check = subprocess.run(
        [sys.executable, str(host_script), "--selftest"], capture_output=True, text=True
    )
    try:
        report = json.loads(check.stdout or "{}")
    except json.JSONDecodeError:
        report = {}
    if check.returncode != 0 or not report.get("ok"):
        die(f"самопроверка не прошла: {report.get('error') or check.stderr.strip()[:200]}")
    say(f"Xray: {report.get('xray', 'unknown')}")

    if "--autostart" in sys.argv:
        result = subprocess.run(
            [sys.executable, str(host_script), "--autostart-enable"],
            capture_output=True,
            text=True,
        )
        if result.returncode == 0:
            say("Автозапуск Xray включён")
        else:
            say("Не удалось включить автозапуск")

    say("Готово.")
    print(
        "\nДальше:\n"
        "  1. Firefox: установите из https://addons.mozilla.org/firefox/addon/tabhaze/\n"
        "  2. Chrome/Edge/Opera: chrome://extensions → режим разработчика → «Загрузить распакованное»\n"
        "     → папка extension-chrome\n"
        "  3. Иконка Tabhaze → Настройки → вставьте ссылку на подписку\n"
    )
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
