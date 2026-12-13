# Tabhaze 1.1.0 — release notes

## GitHub release body

```
Tabhaze 1.1.0 — a big feature release.

• Interface language switch: AUTO / RU / EN
• Fail-closed kill switch: assigned tabs are blocked when Xray is down
• Automatic subscription refresh: manual / 6h / 12h / daily / weekly, retry with backoff, optional refresh on start
• Per-node diagnostics: port, exit IP, HTTP, IPv4/IPv6, latency, copyable report
• Domain rules: exact / suffix / wildcard, actions: profile, direct, block, fastest
• Import full Xray JSON configs (whitelisted outbounds only)
• Update Xray from the settings page (SHA-256, backup, rollback)
• Node management: favourites, hide, disable, rename, hide dead
• Latency history: success rate, min/avg/max, CSV export
• Backup and restore settings (checksum-protected, keys optional)
• Notifications for Xray failures and failed refreshes (5 min cooldown)
• Multiple subscriptions with names, priorities and per-source status
• LAN/localhost/private networks always go direct
• Secret masking in errors and logs

Requires Firefox 142+. The add-on needs the free local helper (Python + Xray):
https://github.com/Tochki/Tabhaze
```

## AMO version notes (visible to users)

```
Big update: language switch (AUTO/RU/EN), automatic subscription refresh, domain rules, node favourites and latency history, import of Xray JSON configs, in-app Xray updates, multiple subscription sources, LAN bypass, settings backup and optional notifications. Requires Firefox 142+.
```

Russian version:

```
Большое обновление: переключатель языка (AUTO/RU/EN), автообновление подписки, правила по доменам, избранные узлы и история пинга, импорт Xray JSON, обновление Xray из интерфейса, несколько подписок, LAN-исключения, резервные копии настроек и уведомления. Требуется Firefox 142+.
```

## Reviewer notes (1.1.0)

```
1.1.0 adds two permissions:
- "alarms": periodic background refresh of the user's subscription. No data leaves the machine; the alarm only re-downloads the subscription URL configured by the user.
- "notifications": optional system notifications when the local Xray process fails or a subscription refresh fails. They contain no keys, URLs or identifiers and can be disabled in settings.

Everything else is unchanged from 1.0.x: native messaging starts a local Xray helper, proxy.onRequest routes assigned tabs through a local SOCKS port, no telemetry, no remote code.

The add-on cannot work without the helper. Test plan:
1. Install the helper: python3 install.py (Linux/macOS) or python install.py (Windows) from https://github.com/Tochki/Tabhaze
2. Load the add-on, open Settings, paste a VLESS/Reality subscription URL, press "Refresh and apply".
3. Pick a country for a tab; verify the exit IP at https://ipinfo.io
4. Optional: Settings → Diagnostics → "Run diagnostics" (port, exit IP, IPv4/IPv6, latency)
5. Optional: Settings → "Check Xray updates"

Source code (not minified): https://github.com/Tochki/Tabhaze
Privacy policy: https://github.com/Tochki/Tabhaze/blob/main/PRIVACY.md
```

## Checklist before upload

- [ ] `python3 -m unittest discover -s host/tests` — green
- [ ] `node --test "extension/tests/*.test.js"` — green
- [ ] `npx web-ext lint --source-dir extension` — 0 errors/warnings
- [ ] Upload `dist/tabhaze-1.1.0.zip` to AMO
- [ ] Paste version notes + reviewer notes
- [ ] After approval: update README badge and repository Website
