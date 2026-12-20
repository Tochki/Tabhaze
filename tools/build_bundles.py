#!/usr/bin/env python3
"""Собирает артефакты релиза (zip дополнения и beginner-архив) в dist/."""

from __future__ import annotations

import json
import os
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "extension"
EXT_CHROME = ROOT / "extension-chrome"
DIST = ROOT / "dist"

def add_tree(archive: zipfile.ZipFile, source: Path, prefix: str, skip_dirs: set[str]) -> None:
    for base, dirs, files in os.walk(source):
        dirs[:] = [name for name in dirs if name not in skip_dirs and not name.startswith(".")]
        for name in files:
            if name.endswith((".pyc", ".tmp")):
                continue
            path = Path(base) / name
            archive.write(path, Path(prefix) / path.relative_to(source))

def main() -> int:
    version = json.loads((EXT / "manifest.json").read_text())["version"]
    DIST.mkdir(exist_ok=True)

    addon = DIST / f"tabhaze-{version}.zip"
    with zipfile.ZipFile(addon, "w", zipfile.ZIP_DEFLATED) as archive:
        add_tree(archive, EXT, "", {"tests", "__pycache__"})

    bundle = DIST / f"tabhaze-firefox-{version}.zip"
    with zipfile.ZipFile(bundle, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in ("START.html", "install.py", "install_gui.py", "install.bat", "install-gui.bat", "uninstall.bat", "LICENSE", "PRIVACY.md", "CHANGELOG.md"):
            archive.write(ROOT / name, Path("Tabhaze") / name)
        add_tree(archive, EXT, "Tabhaze/extension", {"tests", "__pycache__"})
        add_tree(archive, ROOT / "host", "Tabhaze/host", {"tests", "__pycache__"})

    chrome = DIST / f"tabhaze-chrome-{version}.zip"
    with zipfile.ZipFile(chrome, "w", zipfile.ZIP_DEFLATED) as archive:
        add_tree(archive, EXT_CHROME, "", {"tests", "__pycache__"})
    print(chrome)

    print(addon)
    print(bundle)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
