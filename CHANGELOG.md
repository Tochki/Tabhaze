# Changelog

## 1.1.2 — 2026-12-20

- **Windows:** `install.bat` and `install-gui.bat` for one-click setup,
  `uninstall.bat`; the native host launcher uses the Python that ran the
  installer, so it works without Python in PATH.
- `host/install.sh` and `host/install.ps1` are now thin wrappers around
  `install.py` (no more divergent installers).
- `install.bat` registers the helper for Firefox, Chrome, Edge and Brave.
- Extension setup screen is platform-aware: on Windows it shows `install.bat`,
  a download button and SmartScreen hints.
- Chrome/Chromium build restored (whole-browser) and packaged in releases;
  helper registers native messaging for Chrome/Chromium/Brave/Edge.
- CI: fixed Windows test failure caused by Cyrillic output in cp1252 consoles.
- Docs: Windows guide and wiki updated; uninstall removes Chrome/Edge/Brave
  helper registrations and autostart.

## 1.1.0 — 2026-12-13

Global update.

- Interface language switch: AUTO / RU / EN.
- Fail-closed kill switch: assigned tabs are blocked when Xray is down.
- Automatic subscription refresh: manual / 6 h / 12 h / daily / weekly, retries
  with backoff, optional refresh on Firefox start.
- Domain rules: exact, suffix and wildcard; actions: profile / direct / block /
  fastest.
- Import full Xray JSON configs (whitelisted outbounds only) and single share
  links (vless/vmess/trojan/ss); imported profiles survive subscription refresh.
- Multiple named subscription sources with priority, per-source status and
  errors; the highest-priority source wins on duplicates.
- Node management: favourites (also preferred by «fastest»), hide/disable,
  custom names, «hide dead», bulk actions.
- Latency history: success rate and min/avg/max per node, CSV export.
- Fair ping measurement: plain HTTP request through the tunnel (no TLS), best
  of two endpoints — Russian nodes no longer look artificially slow.
- «Fastest (auto)» tab profile with automatic re-selection after each ping.
- Per-node diagnostics: SOCKS port, exit IP, HTTP, IPv4/IPv6, WebRTC leak check,
  copyable report without secrets.
- In-app Xray updates: version check, SHA-256 verification, backup and rollback.
- Backup and restore of all settings (checksum-protected, keys optional).
- Notifications for Xray failures and failed refreshes (5-minute cooldown).
- LAN/localhost/private networks and custom CIDR ranges always go direct.
- Tabbed settings (General, Customization, Subscriptions and keys, Routing,
  Nodes, Diagnostics, Console) with a persistent event log.
- Customization: AUTO / light / dark theme and six accent colours.
- Installer: SHA-256 verification, self-test, rollback, `--autostart` and a
  Tkinter GUI (`install_gui.py`).
- Optional Xray autostart at system login (XDG, LaunchAgent, Windows Startup).
- CI: Python 3.10–3.13 + macOS/Windows matrix, secret scan, packaging job.
- Removed the experimental Chrome build: Chrome has no per-tab proxy API.

## 1.0.2 — 2026-12-13

- «Fastest (auto)» profile, ping button in the popup, Happy Eyeballs address
  racing for faster connection setup.

## 1.0.1 — 2026-12-12

- PNG icons in the package, removed the misleading Android compatibility flag,
  minimum Firefox 142.

## 1.0.0 — 2026-12-12

First stable release: localization (ru/en), English documentation, screenshots,
tab assignments that survive reloads.

## 0.5.0 — 2026-12-12

- Project renamed to Tabhaze.
