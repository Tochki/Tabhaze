# Tabhaze

**Per-tab VPN for Firefox.** Plug in your own subscription — the same links you
use in Happ — and route each tab through a different country while everything
else goes direct. No system-wide VPN, no traffic from other apps, no telemetry.

[![CI](https://github.com/Tochki/Tabhaze/actions/workflows/ci.yml/badge.svg)](https://github.com/Tochki/Tabhaze/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Firefox 140+](https://img.shields.io/badge/Firefox-140%2B-orange.svg)](https://www.mozilla.org/firefox/)
[![Platforms](https://img.shields.io/badge/platform-Linux%20%7C%20macOS%20%7C%20Windows-lightgrey.svg)](#requirements)

![Tabhaze](docs/screenshots/store-popup.png)

## Why Tabhaze

Most VPN extensions either ship someone else's servers or take over the whole
system. Tabhaze does neither: it takes **your** subscription (VLESS/Reality,
VMess, Trojan, Shadowsocks), starts a local Xray core and gives every browser
tab its own SOCKS port. One tab can open a German site, another a Russian one,
a third can stay on your home connection.

```
tab 1 (DE) ──┐
tab 2 (RU) ──┼──> Firefox proxy.onRequest ──> local SOCKS ports ──> Xray-core ──> your servers
tab 3      ──┘          (by tabId)             127.0.0.1:21000…
```

## Features

- **Per-tab countries** — a proxy profile is bound to a tab, not to the browser.
- **Your own keys** — subscription URL (base64 or plain link list) or single
  `vless://`, `vmess://`, `trojan://`, `ss://` links.
- **Full panel configs** — subscription panels return richer Xray configs to
  known clients; Tabhaze requests those, which makes most nodes actually work.
- **Ping in the list** — nodes are measured automatically after applying a
  subscription and sorted by latency.
- **Fastest (auto)** — a tab can follow the lowest-latency node and switch to a
  better one automatically after each measurement.
- **Domain rules** — send a site direct, through a specific profile, through the
  fastest node or block it; exact domains, suffixes and wildcards.
- **Xray JSON import** — paste or load a full Xray config; only whitelisted
  outbound fields are accepted and imported profiles survive subscription
  refreshes.
- **In-app Xray updates** — version check, SHA-256 verification, backup and
  automatic rollback.
- **Node management** — favourites (preferred by «fastest»), hide/disable,
  custom names, «hide dead» and bulk actions.
- **Latency history** — success rate and min/avg/max per node, CSV export.
- **Backup and restore** — checksum-protected settings export with an option to
  exclude subscription URLs and imported keys.
- **Notifications** — optional alerts when Xray dies or a refresh fails.
- **Tabbed settings** — separate tabs for subscriptions and keys, routing, nodes,
  diagnostics, plus a built-in console with the event log.
- **Multiple subscriptions** — named sources with priority and per-source
  status; the highest-priority source wins on duplicates.
- **LAN bypass** — localhost and private networks always go direct.
- **Works next to a system VPN** — on Linux the tunnel is pinned to the physical
  interface, so Happ/WireGuard running in TUN mode does not break it.
- **Cross-platform helper** — Linux, macOS and Windows, one installer that
  detects the OS.
- **Fail-closed** — if Xray is down, assigned tabs are blocked instead of
  silently going direct; the popup shows a red notice.
- **Private by design** — keys never leave the machine, no analytics, no
  third-party servers; tokens are masked in error messages.

## Screenshots

| Popup — pick a country for the current tab | Settings — subscription, ping, diagnostics |
| --- | --- |
| ![Popup](docs/screenshots/popup.png) | ![Settings](docs/screenshots/options.png) |

## Requirements

| | |
| --- | --- |
| Browser | Firefox 140+ |
| OS | Linux, macOS, Windows 10/11 |
| Python | 3.10+ |
| curl | bundled with Linux/macOS; built into Windows 10+ |

Chrome/Edge are **not** supported: they have no per-tab proxy API. An
experimental browser-wide build lives in `extension-chrome/` and is not part of
the installer or the guide.

## Install

Firefox extensions cannot open VPN connections by themselves, so Tabhaze needs a
small local helper (Python + Xray). The helper is installed once:

```bash
python3 install.py     # Linux / macOS
python install.py      # Windows
```

The installer detects the OS and architecture, verifies the Xray SHA-256
checksum, sets up the native messaging host, registers it with Firefox and runs
a self-test. A Tkinter GUI is available too: `python install_gui.py` (or
`python3 install_gui.py`). Add `--autostart` to start Xray at system login.

Then load the extension:

1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** → `extension/manifest.json`.
3. Open Tabhaze → **Settings** → paste your subscription URL → **Refresh & apply**.
4. Pick a country for the current tab in the popup.

Beginners can open **`START.html`** — a step-by-step guide that detects the OS
and copies commands for you.

Alternative installers: `bash host/install.sh` (Linux/macOS) or
`powershell -File host\install.ps1` (Windows).
Remove everything with `host/uninstall.sh` / `host/uninstall.ps1`.

> The temporary add-on disappears when Firefox restarts. Permanent installation
> requires signing on addons.mozilla.org — see [docs/STORE.md](docs/STORE.md).

## Usage

- Click the toolbar icon and choose a country: that tab switches instantly.
- **No VPN (direct)** removes the assignment.
- The toolbar badge shows the country code of the active tab.
- **Settings → Check nodes** measures every node and shows which keys are alive.
- Assignments survive page reloads and extension restarts; after a browser
  restart they are restored only for the same site origin.

## Supported protocols

`vless://` (RAW/Reality, XHTTP, gRPC, WebSocket, HTTPUpgrade, Vision),
`vmess://`, `trojan://`, `ss://` (without plugins). Subscriptions in base64 and
plain formats are supported.

## How it works

1. The background script downloads the subscription through the native host and
   keeps `profile → local SOCKS port` in the extension storage.
2. The host (`host/tabhaze_host.py`) parses the keys, writes an Xray config with
   one localhost inbound per profile and starts Xray detached.
3. For every request Firefox asks `proxy.onRequest`; Tabhaze returns the port of
   the tab's profile, or `direct` for unassigned tabs.

More details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Security & privacy

- Keys and the generated Xray config stay local (`~/.cache/tabhaze/`, mode 600).
- The subscription is downloaded by the helper directly from the URL you
  provided; no project servers are involved.
- No telemetry, no analytics, no ads.
- The extension does not read page content; it only chooses a proxy.
- Read the full [privacy policy](PRIVACY.md).

## Limitations

- One profile per tab (not per site or per request).
- Firefox does not proxy UDP/QUIC or WebRTC over SOCKS. For strict privacy set
  `media.peerconnection.enabled = false` in `about:config`.
- Node availability depends on your subscription — use the built-in node check.
- The local SOCKS ports are reachable by other local processes; avoid running
  the helper on shared machines.

## Development

```bash
python3 -m unittest discover -s host/tests -v   # parser, config, platform layer
node --test "extension/tests/*.test.js"         # extension logic
npx web-ext lint --source-dir extension         # manifest lint
```

CI runs the Python suite on 3.10–3.13 across Linux, macOS and Windows, the
extension tests, `web-ext lint`, a secret scan (`tools/check_secrets.py`) and a
packaging job (`tools/build_bundles.py`). Headless harnesses are described in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Project layout

```
extension/          Firefox add-on (MV3 event page)
extension-chrome/   experimental browser-wide Chrome build
host/               native messaging host + Xray config generator
docs/               architecture, development, store guide, screenshots
install.py          cross-platform installer
START.html          beginner-friendly install guide
```

## Browser compatibility

Firefox is the primary target. An experimental whole-browser Chrome build lives
in `extension-chrome/`; see [docs/BROWSERS.md](docs/BROWSERS.md) for the feature
matrix and limitations.

## Roadmap

- Publish on addons.mozilla.org (signing).
- Auto-refresh subscriptions on a timer.
- Bind profiles to containers/sites in addition to tabs.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT — see [LICENSE](LICENSE).

---

Русская версия: [README.ru.md](README.ru.md)
