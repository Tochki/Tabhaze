#!/usr/bin/env bash
# Remove the Tabhaze native host (Linux/macOS).
set -euo pipefail

APP="tabhaze"
case "$(uname -s)" in
  Darwin)
    DATA_DIR="$HOME/Library/Application Support/Tabhaze"
    STATE_DIR="$HOME/Library/Caches/Tabhaze"
    DIRS=("$HOME/Library/Application Support/Mozilla/NativeMessagingHosts")
    ;;
  *)
    DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/$APP"
    STATE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/$APP"
    DIRS=(
      "$HOME/.mozilla/native-messaging-hosts"
      "$HOME/.var/app/org.mozilla.firefox/.mozilla/native-messaging-hosts"
      "$HOME/snap/firefox/common/.mozilla/native-messaging-hosts"
      "$HOME/.config/google-chrome/NativeMessagingHosts"
      "$HOME/.config/chromium/NativeMessagingHosts"
      "$HOME/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts"
      "$HOME/.config/microsoft-edge/NativeMessagingHosts"
    )
    ;;
esac

for pid in $(python3 - "$STATE_DIR/state.json" <<'PY'
import json, sys
try:
    print(" ".join(str(p) for p in json.load(open(sys.argv[1])).get("pids", [])))
except Exception:
    pass
PY
); do
  kill "$pid" 2>/dev/null || true
done

for dir in "${DIRS[@]}"; do
  rm -f "$dir/$APP.json"
done

rm -f "$HOME/.config/autostart/tabhaze.desktop"
if [ "$(uname -s)" = "Darwin" ]; then
  launchctl unload "$HOME/Library/LaunchAgents/com.tabhaze.autostart.plist" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/com.tabhaze.autostart.plist"
fi
rm -rf "$DATA_DIR" "$STATE_DIR"
echo "Tabhaze host удалён."
