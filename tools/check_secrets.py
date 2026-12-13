#!/usr/bin/env python3
"""Fail CI when a secret looks committed. Scans tracked files only."""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

PATTERNS = {
    "private key": re.compile(r"-----BEGIN (?:RSA |OPENSSH |EC |PGP )?PRIVATE KEY-----"),
    "github token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}\b"),
    "github pat": re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b"),
    "aws key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "slack token": re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    "real subscription link": re.compile(r"https?://[^\s\"']+/sub/[A-Za-z0-9]{12,}"),
}

# Files that intentionally contain example (fake) links.
ALLOWLIST = {
    "docs/example-sub.txt",
    "docs/harness.example.js",
}


def tracked_files() -> list[Path]:
    result = subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True)
    return [Path(line) for line in result.stdout.splitlines() if line.strip()]


def main() -> int:
    findings: list[str] = []
    for path in tracked_files():
        if (
            path.as_posix() in ALLOWLIST
            or "tests" in path.parts
            or path.suffix in {".png", ".jpg", ".zip"}
        ):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        for line_number, line in enumerate(text.splitlines(), start=1):
            if "example.com" in line or "example.org" in line:
                continue
            for name, pattern in PATTERNS.items():
                if pattern.search(line):
                    findings.append(f"{path}:{line_number}: possible {name}")

    if findings:
        print("Potential secrets found:", file=sys.stderr)
        for finding in findings:
            print(f"  {finding}", file=sys.stderr)
        return 1
    print("No secrets found in tracked files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
