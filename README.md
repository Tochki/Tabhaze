# Tabhaze

**Per-tab VPN for Firefox.** Bring your own subscription (or a single key), pick a
country for each tab, and keep the rest of the browser direct.

![Tabhaze](docs/screenshots/store-popup.png)

[![CI](https://github.com/Tochki/Tabhaze/actions/workflows/ci.yml/badge.svg)](https://github.com/Tochki/Tabhaze/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Firefox 142+](https://img.shields.io/badge/Firefox-142%2B-orange)
[![Firefox Add-ons](https://img.shields.io/amo/v/tabhaze?label=Firefox%20Add-ons)](https://addons.mozilla.org/firefox/addon/tabhaze/)

Tabhaze is the add-on Firefox has been missing: [Happ](https://happ.su)-style
per-tab routing without a proprietary client. It talks to Xray-core locally and
never sends your keys anywhere.

## Features

- **Per-tab country** — a tab gets one profile; everything else stays direct.
- **Any subscription** — VLESS/Reality, VMess, Trojan, Shadowsocks; panels are
  fetched with the Happ user-agent so you get full configs, not broken links.
- **Single keys** — paste `vless://…`, `vmess://…`, `trojan://…` or `ss://…`.
- **Multiple sources** — named subscriptions with priority and per-source status.
- **Fastest (auto)** — picks the node with the best measured latency.
- **Fail-closed kill switch** — an assigned tab is blocked if Xray dies, never
  silently sent direct.
- **Domain rules** — exact / suffix / wildcard → profile, direct, block, fastest.
- **LAN bypass** — localhost, private ranges and your own CIDR list stay direct.
- **Node tools** — favourites, hide, disable, rename, latency history (CSV).
- **Diagnostics** — port, exit IP, HTTP, IPv4/IPv6, WebRTC leak check, Xray update.
- **Backup** — checksum-protected export/import, keys optional.
- **Customization** — AUTO/light/dark theme, six accent colours.
- **RU/EN interface** — AUTO follows Firefox, or switch manually.
- **No telemetry** — everything runs on your machine.

| Popup | Settings |
| --- | --- |
| ![Popup](docs/screenshots/popup.png) | ![Settings](docs/screenshots/options.png) |

More screenshots: [routing](docs/screenshots/routing.png),
[customization](docs/screenshots/customization.png),
[console](docs/screenshots/console.png), [light theme](docs/screenshots/popup-light.png).

## Requirements

- Firefox **142 or newer**.
- Python **3.10+**.
- Xray-core — the installer downloads it (SHA-256 verified).
- Windows 10/11, macOS 12+ or a modern Linux desktop.

## Installation

The add-on needs a small local helper: Firefox extensions cannot start Xray or
open local ports on their own. The helper is installed once.

**Full guides:** [Installation](https://github.com/Tochki/Tabhaze/wiki/Installation) ·
[Установка (RU)](https://github.com/Tochki/Tabhaze/wiki/Installation-RU)

### Windows

1. Install [Python 3.10+](https://www.python.org/downloads/windows/) and tick
   **“Add python.exe to PATH”**.
2. Download `tabhaze-1.1.2.zip` from
   [Releases](https://github.com/Tochki/Tabhaze/releases), unpack it.
3. **Double-click `install.bat`.** It finds Python, downloads Xray, verifies
   SHA-256, registers the helper for Firefox/Chrome/Edge/Brave and runs a
   self-test. If SmartScreen appears: **More info → Run anyway**.

   Prefer a window? Double-click `install-gui.bat` and press **Install**.
   Fallback in a terminal: `python install.py`.
4. Install the add-on from
   [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/tabhaze/) →
   **Add to Firefox**. For development you can instead load
   `extension/manifest.json` via `about:debugging` → **This Firefox** →
   **Load Temporary Add-on**.
5. Open the add-on: paste your subscription, press **Refresh and apply**, choose
   a country for the tab.

### macOS / Linux

```bash
python3 install.py
# optional GUI: python3 install_gui.py
# optional autostart: python3 install.py --autostart
```

Then install the add-on the same way as above. The installer registers the
native messaging host and checks that Xray starts.

> Tabhaze is published on [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/tabhaze/)
> and installs permanently from there. Temporary add-ons loaded through
> `about:debugging` disappear when Firefox restarts; for unsigned development
> builds use Firefox Developer Edition with
> `xpinstall.signatures.required = false`.
>
> If Firefox says a temporary add-on is corrupt, copy the `extension` folder to
> an ASCII-only path (e.g. `cp -r extension ~/tabhaze-extension`) and load
> `manifest.json` from there; paths with Cyrillic characters can break the file
> picker. More: [Troubleshooting](https://github.com/Tochki/Tabhaze/wiki/Troubleshooting).

## First run

1. Open the Tabhaze popup → **Settings**.
2. **Subscriptions and keys** → paste a subscription URL → **Save and refresh**.
3. In the popup pick a country for the current tab, or **Fastest (auto)**.
4. Verify the exit IP in **Diagnostics** or at [ipinfo.io](https://ipinfo.io).

Routing details: [Routing](https://github.com/Tochki/Tabhaze/wiki/Routing) ·
[Маршрутизация (RU)](https://github.com/Tochki/Tabhaze/wiki/Routing-RU).

## Chrome (whole browser)

Chrome has no per-tab proxy API, so the Chrome build switches the country for
the **whole browser**. It uses the same helper and supports subscriptions,
fastest (auto) and AUTO/RU/EN.

1. Re-run the installer (`python3 install.py` / `python install.py`) so the
   Chrome native messaging host is registered.
2. `chrome://extensions` → Developer mode → **Load unpacked** → `extension-chrome`.
3. Open the popup → Settings → paste a subscription.

Feature matrix and limitations: [docs/BROWSERS.md](docs/BROWSERS.md).

## How it works

```
Firefox tab ──proxy.onRequest──▶ 127.0.0.1:21xxx (SOCKS)
                                        │
                                 Xray-core (one inbound per profile)
                                        │
                                   your server
```

The native host downloads subscriptions, builds an Xray config with one local
SOCKS inbound per profile and starts Xray detached. The extension returns the
matching port for each tab. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Security & privacy

- Keys and subscriptions stay in `storage.local` and in the helper's data
  directory (mode `0600`).
- Errors shown in the UI and console have tokens masked.
- No analytics, no accounts, no remote code.
- The helper listens on `127.0.0.1` only.

Read [PRIVACY.md](PRIVACY.md).

## Limitations

- Per-tab routing is Firefox-only; Chrome/Edge are not supported.
- Container support is implemented but disabled (`CONTAINERS_ENABLED = false`)
  until it is verified in real Firefox.
- WebRTC is not proxied by Firefox; the diagnostics page can check for leaks.
- Android is not supported.

## Development

```bash
python3 -m unittest discover -s host/tests
node --test "extension/tests/*.test.js"
npx web-ext lint --source-dir extension
python3 install.py            # install/update the helper
node docs/harness.example.js  # headless end-to-end check (needs TABHAZE_SUB)
```

Layout: `extension/` add-on, `host/` native host and Xray config builder,
`docs/` architecture and screenshots, `tools/` CI helpers. See
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Links

- [Wiki](https://github.com/Tochki/Tabhaze/wiki) — installation, routing, FAQ
- [Releases](https://github.com/Tochki/Tabhaze/releases)
- [Changelog](CHANGELOG.md)
- [Privacy](PRIVACY.md)
- [Architecture](docs/ARCHITECTURE.md)

## License

MIT — see [LICENSE](LICENSE).
