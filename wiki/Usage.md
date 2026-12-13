# Usage

## Popup

![Popup](https://raw.githubusercontent.com/Tochki/Tabhaze/main/docs/screenshots/popup.png)

- **No VPN (direct)** — the tab bypasses the proxy.
- **⚡ Fastest (auto)** — best measured node, recalculated after every ping.
- **Country** — a specific profile for the current tab.
- **Search** — filter by country name.
- **Ping** — test all nodes.
- **“Direct for this site” / “VPN for this site”** — quick rule for the current
  domain.

The choice is kept for the tab and survives page reloads while the tab is open.
New tabs go direct by default.

## Subscriptions and keys

**Settings → Subscriptions and keys.**

- **Sources** — several subscriptions with name, priority and status. The
  highest-priority source wins on duplicate nodes.
- **Add keys** — one share link per line: `vless://`, `vmess://`, `trojan://`,
  `ss://`. Imported keys survive subscription refreshes.
- **Import Xray JSON** — paste a config or choose a file; only whitelisted
  outbound fields are used.

## Nodes

**Settings → Nodes.**

- ★ favourite (preferred by «fastest»);
- 👁 hide, ⏸ disable, ✎ rename;
- hide dead, clear history, CSV export;
- the table shows latency, success rate and min/avg/max.

## Backup

**General → Backup and restore.** Checksum-protected JSON export. “Include keys”
adds subscription URLs and imported profiles.

## Theme and language

**Customization**: AUTO (match browser) / light / dark and six accent colours.
Interface language: AUTO/RU/EN in General.

## Console

**Console** keeps the last 200 events (refresh, apply, errors). Copy the log when
reporting a bug.

## Diagnostics

**Diagnostics** checks the port, exit IP, HTTP, IPv4/IPv6, WebRTC leaks and can
update Xray. The report contains no keys.
