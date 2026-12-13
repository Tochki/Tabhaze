#!/usr/bin/env bash
# Publish wiki/*.md to https://github.com/Tochki/Tabhaze/wiki.
# GitHub creates the wiki repository after the first page is saved in the UI.
set -euo pipefail

URL="git@github.com:Tochki/Tabhaze.wiki.git"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if ! git clone -q "$URL" "$TMP/wiki" 2>/dev/null; then
  echo "Wiki repo is not available yet." >&2
  echo "Open https://github.com/Tochki/Tabhaze/wiki, press 'Create the first page', save it, then re-run this script." >&2
  exit 1
fi

cp "$ROOT"/wiki/*.md "$TMP/wiki/"
git -C "$TMP/wiki" add -A
if git -C "$TMP/wiki" diff --cached --quiet; then
  echo "Wiki is already up to date."
  exit 0
fi
git -C "$TMP/wiki" -c user.name="Tochki" -c user.email="tochki119@gmail.com" commit -m "docs: Tabhaze wiki (EN/RU)"
git -C "$TMP/wiki" push origin master
echo "Wiki published."
