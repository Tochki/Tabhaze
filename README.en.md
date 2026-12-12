# Tab VPN

Per-tab VPN for Firefox: pick a country for each tab from your own subscription
(the same share links you use in Happ), while the rest of the browser goes direct.

> **Русская версия:** [README.md](README.md)

```
tab 1 (RU) ──┐
tab 2 (DE) ──┼──> Firefox proxy.onRequest ──> local SOCKS ports ──> Xray-core ──> your servers
tab 3      ──┘          (by tabId)             127.0.0.1:21000…        (vless/vmess/trojan/ss)
```

## Why a helper app is required

Firefox extensions cannot open raw TCP/TLS sockets, so they cannot speak
VLESS/Reality themselves. The tunnel is handled by a small local helper
(Python + Xray-core); the extension only decides which local SOCKS port each tab
gets. Other projects (Hovpn, Browser v2ray Runner, Homa) use the same approach.

## Features

- Import a subscription URL (base64 or plain list) or individual share links.
- `vless://` (TCP/Reality, gRPC, xHTTP, WS, HTTPUpgrade, Vision), `vmess://`,
  `trojan://`, `ss://`.
- One profile = one local SOCKS port; assign a profile to a tab.
- Country badge on the toolbar icon for the active tab.
- Latency per node right in the list, measured automatically after applying a
  subscription; nodes are sorted by ping.
- The tunnel is bound to the physical interface, so it is independent of a
  system-wide VPN (Happ, WireGuard).
- Everything stays local: keys and config live in `~/.cache/tabvpn/` (mode 600).
- If an active VPN tunnel (Happ, WireGuard) blackholes the subscription server,
  the helper retries the download through the physical uplink.

## Requirements

| | |
| --- | --- |
| Browser | Firefox 140+ (per-tab country) or Chrome/Chromium/Edge 116+ (whole-browser country) |
| OS | Linux, macOS, Windows 10/11 |
| Python | 3.10+ |
| curl | shipped with Linux/macOS; built into Windows 10+ |

Chrome has no `proxy.onRequest` with `tabId`, so there the country applies to the
whole browser — a platform limitation, not an extension one.

## Install## Install

```bash
bash host/install.sh          # Linux / macOS: Xray + native host + manifest
```

```powershell
powershell -ExecutionPolicy Bypass -File host\install.ps1   # Windows
```

Then: Firefox -> `about:debugging#/runtime/this-firefox` -> Load Temporary
Add-on... -> `extension/manifest.json`; Extension -> Settings -> paste
subscription URL -> Refresh & apply.

### Chrome / Chromium / Edge

1. Run the same host installer — it also writes the Chrome native messaging
   manifest (install Chrome first, or re-run the installer later).
2. `chrome://extensions` -> Developer mode -> **Load unpacked** -> `extension-chrome`.
3. Tab VPN -> Settings -> subscription -> Refresh & apply; pick a country in the
   popup (applies to the whole browser).

Publishing: [docs/STORE.md](docs/STORE.md).

Build an `.xpi` with `npx web-ext build --source-dir extension`, or sign it on
addons.mozilla.org. A ready-made zip is produced into `dist/`.

Xray runs detached and survives browser restarts on purpose; use
Settings -> "Stop Xray" to shut the tunnels down. Remove the helper with `bash host/uninstall.sh`.

## Full configs instead of links

Subscription panels answer differently per client: a stripped-down link list for
generic user agents, full Xray JSON configs for Happ/v2rayNG. The helper pretends
to be such a client and takes the full config (6 -> 20 working nodes out of 27 on
the test subscription).

## How it works

1. The background script collects links from your subscription and sends them to
   the native host.
2. The host parses the links, writes an Xray config with one localhost SOCKS
   inbound per profile, and starts Xray detached.
3. The extension maps `profileId -> port` and answers `proxy.onRequest` with that
   port for assigned tabs and `{type: "direct"}` for everything else.

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Limitations

- One profile per tab (not per site or per request).
- Firefox does not proxy UDP/QUIC or WebRTC over SOCKS; disable WebRTC
  (`media.peerconnection.enabled = false`) if that matters to you.
- Node availability depends on your subscription — use the built-in node check.

## Development

```bash
python3 -m unittest discover -s host/tests -v
node --test extension/tests/
npx web-ext lint --source-dir extension
```

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT — see [LICENSE](LICENSE).
