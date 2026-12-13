# Changelog

## 1.2.0 — unreleased

- **Customization tab**: theme AUTO / light / dark and six accent colours;
  AUTO follows the browser's `prefers-color-scheme`.
- Popup: theme is applied from the saved setting; the «Direct for this site» /
  «VPN for this site» buttons got breathing room above the footer.
- Ping measurement reworked: a plain HTTP request through the tunnel (no TLS)
  instead of a full HTTPS handshake, best of two endpoints. Russian nodes no
  longer look artificially slow.

- Settings page split into tabs: General, Subscriptions and keys, Routing,
  Nodes, Diagnostics and Console.
- New **Console** tab: a persistent event log (refresh, apply, errors, imports,
  updates) with clear and copy actions.
- Log entries are capped at 200 and stored locally.
- CI: Python 3.10–3.13, macOS and Windows matrix, secret scan, packaging job;
  the release workflow now refuses to publish when the secret scan fails.
- Tests: mocked subscription fetch, Xray config generation (interface, Happy
  Eyeballs, routing) and proxy decisions for domain rules.
- **WebRTC leak check** in Diagnostics: gathers ICE candidates and warns when a
  public IP is exposed (WebRTC is not proxied by Firefox).
- **Custom CIDR ranges** for the LAN bypass, editable in Routing.
- Installer: SHA-256 verification of the Xray download, backup and rollback,
  post-install self-test, `--autostart` flag and a Tkinter GUI
  (`install_gui.py`).
- Removed the experimental Chrome build: Chrome has no per-tab proxy API, and
  a whole-browser country switcher is a different product. Tabhaze is
  Firefox-only.

## 1.1.1 — 2026-12-13

- Fixed: the auto-refresh interval selector snapped back to the previous value —
  `publicState` was missing `autoRefresh` (and several other settings), so the UI
  reverted after saving.
- Fixed: long subscription error text overflowed the sources table; it is now
  truncated with a tooltip.
- Added: import single share links (`vless://`, `vmess://`, `trojan://`, `ss://`)
  next to JSON configs; imported keys survive subscription refresh.
- Added regression tests for background state and share-link parsing.

## 1.1.0 — 2026-12-13

- Manual interface language: AUTO (follow the browser), Russian or English.
  The choice is saved and shared by the popup and the settings page.
- **Kill switch UX**: assigned tabs fail closed (blocked local port) when Xray is
  down; the popup shows a red notice and settings show the protection state.
- **Secret hygiene**: subscription tokens and credentials are masked in error
  messages, the helper state file is created with mode 600.
- **Automatic subscription refresh**: manual / 6 h / 12 h / 24 h / weekly, an
  optional refresh on Firefox start, and exponential backoff retries. A failed
  refresh keeps the previous node list and does not touch running tunnels.
- **Extended diagnostics**: per-node check of the local SOCKS port, exit IP,
  HTTP reachability, IPv4/IPv6 support and latency, with a copyable report that
  contains no keys.
- **Domain rules**: exact domain, ``*.example.com`` wildcard and suffix rules
  with actions «profile / direct / block / fastest», managed in settings; the
  popup has one-click «VPN for this site» and «Direct for this site». Priority:
  exact > wildcard > suffix, longest pattern wins. Tab assignments still take
  precedence over domain rules.
- **Firefox Containers** — implemented but disabled in 1.1.0 until verified in a
  real browser (no `contextualIdentities` permission in the manifest).
- **Import Xray JSON**: paste or load a full Xray config, only whitelisted
  outbound fields are accepted, inbounds/routing are ignored with a warning;
  imported profiles survive subscription refreshes.
- **Xray update from the UI**: shows the installed version, checks GitHub for
  the latest release, verifies SHA-256, backs up the binary, restarts Xray and
  rolls back automatically if the new build fails to start.
- **Node management**: favourites (also preferred by «fastest»), hide/show,
  temporary disable, custom names, one-click «hide dead», bulk actions.
- **Latency history**: last 30 checks per node with success rate and
  min/avg/max, a «clear history» action and CSV export.
- **Backup and restore**: export/import all settings as checksum-protected JSON,
  with or without subscription URLs and imported keys.
- **Notifications**: optional system notifications when Xray fails or a
  subscription refresh fails, with a 5-minute cooldown per type.
- **Multiple subscriptions**: named sources with priority, enable/disable,
  per-source status and errors; nodes from the highest-priority source win.
- **Split tunneling (LAN)**: localhost, LAN and private ranges always connect
  directly; the bypass can be disabled in settings.

## 1.0.2 — 2026-12-13

- **Fastest (auto)** tab profile: the tab follows the lowest-latency node and
  re-picks automatically after every ping measurement.
- Popup shows the best node's latency and has a **Ping** button to re-measure
  without opening settings.
- Faster connection setup: Happy Eyeballs address racing and IPv4/IPv6
  resolution strategy on every outbound — fewer multi-second stalls on networks
  with broken IPv6.

## 1.0.1 — 2026-12-12

- PNG icons in the package (the AMO listing showed a placeholder with the SVG
  icon).
- Removed the Android compatibility flag: Tabhaze needs `proxy.onRequest` with a
  tab id, which Firefox for Android does not provide, so the Android badge was
  misleading.

## 1.0.0 — 2026-12-12

First stable release.

- **Localization**: the interface follows the browser language — Russian for
  `ru`, English for everything else (`_locales` + `browser.i18n`).
- **English documentation** as the main README, Russian moved to `README.ru.md`.
- **Screenshots** of the popup and settings, plus a store-ready 1280×800 cover.
- Version 1.0.0 for the Firefox add-on and the experimental Chrome build.

## 0.5.0 — 2026-12-12

- Project renamed to **Tabhaze**: extension, ID, helper, paths, installers, docs.

## 0.4.0 — 2026-12-12

- Single cross-platform `install.py` with OS detection.
- `START.html` — beginner-friendly install guide with OS detection and copy
  buttons.
- Onboarding: the extension opens Settings on install and shows a setup banner
  with the right command when the helper is missing.

## 0.3.0 — 2026-12-12

- Chrome/Chromium/Edge build (`extension-chrome/`): whole-browser country
  switching via `chrome.proxy`.
- Installers register the native messaging host for Chrome as well.
- `host/chrome-origins.json`, privacy policy and store guide.
- Headless Chrome harness (`docs/harness.chrome.js`).

## 0.2.1 — 2026-12-12

- Windows: `python -u` in the `.bat` launcher, `CREATE_BREAKAWAY_FROM_JOB` with
  a fallback so Xray survives the native host exit.
- One persistent native connection instead of a process per command.

## 0.2.0 — 2026-12-12

- Cross-platform release: Windows and macOS installers, platform paths, process
  control, registry support for native messaging.
- `host/hostenv.py` — all OS-specific code in one place.
- Full Xray configs from subscription panels (Happ user-agent): working nodes on
  the test subscription went from 6/29 to 20/27.
- Latency in the node list, measured automatically after applying a
  subscription and sorted by latency.
- Tab assignments survive page and extension reloads and are validated by origin
  after a browser restart.
- The tunnel is pinned to the physical interface on Linux, independent of Happ.

## 0.1.0 — 2026-12-12

- First version: Firefox extension with a country per tab, Xray native host,
  subscription import, node checks.
