#!/usr/bin/env bash
# Tabhaze host installer for Linux and macOS.
# Downloads Xray-core, installs the native messaging host and registers it for
# Firefox. No root required.
set -euo pipefail

APP="tabhaze"
EXT_ID="tabhaze@tabhaze.local"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OS="$(uname -s)"
ARCH="$(uname -m)"

say() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[x]\033[0m %s\n' "$*" >&2; exit 1; }

command -v python3 >/dev/null || die "нужен python3"
command -v curl >/dev/null || die "нужен curl"

if [ "$OS" = "Darwin" ]; then
  DATA_DIR="$HOME/Library/Application Support/Tabhaze"
  MANIFEST_DIRS=("$HOME/Library/Application Support/Mozilla/NativeMessagingHosts")
  case "$ARCH" in
    arm64) XRAY_ASSET="Xray-macos-arm64-v8a.zip" ;;
    x86_64) XRAY_ASSET="Xray-macos-64.zip" ;;
    *) die "неизвестная архитектура: $ARCH" ;;
  esac
elif [ "$OS" = "Linux" ]; then
  DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/$APP"
  MANIFEST_DIRS=("$HOME/.mozilla/native-messaging-hosts")
  [ -d "$HOME/.var/app/org.mozilla.firefox" ] && MANIFEST_DIRS+=("$HOME/.var/app/org.mozilla.firefox/.mozilla/native-messaging-hosts")
  [ -d "$HOME/snap/firefox" ] && MANIFEST_DIRS+=("$HOME/snap/firefox/common/.mozilla/native-messaging-hosts")
  case "$ARCH" in
    x86_64|amd64) XRAY_ASSET="Xray-linux-64.zip" ;;
    aarch64|arm64) XRAY_ASSET="Xray-linux-arm64-v8a.zip" ;;
    *) die "неизвестная архитектура: $ARCH" ;;
  esac
else
  die "неизвестная ОС: $OS (для Windows используйте install.ps1)"
fi

DATA_DIR="$(realpath -m "$DATA_DIR" 2>/dev/null || python3 -c 'import os,sys;print(os.path.realpath(sys.argv[1]))' "$DATA_DIR")"
HOST_DIR="$DATA_DIR/host"

say "Платформа: $OS/$ARCH, каталог: $DATA_DIR"
mkdir -p "$HOST_DIR"

if [ -x "$DATA_DIR/xray" ] && [ "${TABHAZE_FORCE_XRAY:-0}" != "1" ]; then
  say "Xray уже установлен: $("$DATA_DIR/xray" version | head -1)"
else
  say "Скачиваю $XRAY_ASSET…"
  TMP_DIR="$(mktemp -d)"
  TMP_ZIP="$TMP_DIR/xray.zip"
  curl -fsSL --retry 2 --max-time 240 -o "$TMP_ZIP" \
    "https://github.com/XTLS/Xray-core/releases/latest/download/$XRAY_ASSET"
  python3 - "$TMP_ZIP" "$DATA_DIR" <<'PY'
import os, sys, zipfile
zip_path, out_dir = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(zip_path) as archive:
    member = next(
        name for name in archive.namelist()
        if os.path.basename(name) in {"xray", "xray.exe"}
    )
    target = os.path.join(out_dir, os.path.basename(member))
    with archive.open(member) as src, open(target, "wb") as dst:
        dst.write(src.read())
os.chmod(target, 0o755)
PY
  rm -rf "$TMP_DIR"
  say "Xray установлен: $("$DATA_DIR/xray" version | head -1)"
fi

say "Копирую native host…"
install -m 0644 "$SCRIPT_DIR/links.py" "$HOST_DIR/links.py"
install -m 0644 "$SCRIPT_DIR/core.py" "$HOST_DIR/core.py"
install -m 0644 "$SCRIPT_DIR/hostenv.py" "$HOST_DIR/hostenv.py"
install -m 0755 "$SCRIPT_DIR/tabhaze_host.py" "$HOST_DIR/tabhaze_host.py"

cat > "$DATA_DIR/tabhaze-host" <<EOF
#!/bin/sh
exec python3 "$HOST_DIR/tabhaze_host.py" "\$@"
EOF
chmod 0755 "$DATA_DIR/tabhaze-host"

for dir in "${MANIFEST_DIRS[@]}"; do
  mkdir -p "$dir"
  cat > "$dir/$APP.json" <<EOF
{
  "name": "$APP",
  "description": "Tabhaze native host (Xray-core)",
  "path": "$DATA_DIR/tabhaze-host",
  "type": "stdio",
  "allowed_extensions": ["$EXT_ID"]
}
EOF
  say "Манифест: $dir/$APP.json"
done

# --- Chrome / Chromium / Brave / Edge ----------------------------------------
CHROME_ORIGINS="$(python3 - "$SCRIPT_DIR/chrome-origins.json" <<'CHROME_ORIGINS_PY'
import json, sys
default = ["chrome-extension://cpdbbijodliomjlgjpblacgepjmdkokd/"]
try:
    data = json.load(open(sys.argv[1]))
    origins = [item for item in data.get("origins", []) if item]
except Exception:
    origins = []
print(json.dumps(origins or default))
CHROME_ORIGINS_PY
)"

CHROME_DIRS=()
add_chrome() {
  if [ -d "$1" ]; then
    CHROME_DIRS+=("$1/NativeMessagingHosts")
  fi
}

if [ "$OS" = "Darwin" ]; then
  BASE="$HOME/Library/Application Support"
  add_chrome "$BASE/Google/Chrome"
  add_chrome "$BASE/Chromium"
  add_chrome "$BASE/BraveSoftware/Brave-Browser"
  add_chrome "$BASE/Microsoft Edge"
else
  BASE="$HOME/.config"
  add_chrome "$BASE/google-chrome"
  add_chrome "$BASE/chromium"
  add_chrome "$BASE/BraveSoftware/Brave-Browser"
  add_chrome "$BASE/microsoft-edge"
fi

if [ ${#CHROME_DIRS[@]} -eq 0 ]; then
  say "Chrome/Chromium не найден — манифест для Chrome пропущен"
else
  for dir in "${CHROME_DIRS[@]}"; do
    mkdir -p "$dir"
    cat > "$dir/$APP.json" <<CHROME_MANIFEST
{
  "name": "$APP",
  "description": "Tabhaze native host (Xray-core)",
  "path": "$DATA_DIR/tabhaze-host",
  "type": "stdio",
  "allowed_origins": $CHROME_ORIGINS
}
CHROME_MANIFEST
    say "Манифест Chrome: $dir/$APP.json"
  done
fi

say "Готово."
cat <<'EOF'

Дальше:
  1. Firefox → about:debugging#/runtime/this-firefox
  2. «Загрузить временное дополнение…» → extension/manifest.json
  3. Иконка Tabhaze → «Настройки» → вставьте ссылку на подписку → «Обновить и применить»
  4. Откройте вкладку и выберите страну в попапе.
EOF
