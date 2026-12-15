# AMO 1.1.1 — тексты для карточки

## Version notes (RU)

Глобальное обновление: маршрутизация по вкладкам, свои подписки и одиночные ключи,
правила по доменам, диагностика, история пинга, резервные копии, несколько тем
оформления и русский/английский интерфейс. Временное дополнение из
`about:debugging` исчезает после перезапуска Firefox — это нормально.

## Version notes (EN)

Global update: per-tab routing, own subscriptions and single keys, domain rules,
diagnostics, latency history, backups, multiple themes and a Russian/English UI.

## Notes to reviewer

```
Tabhaze routes individual Firefox tabs through a local Xray-core instance.
It is a Firefox-only add-on: per-tab proxy decisions use proxy.onRequest with
the tabId, which Chrome does not provide.

Native helper: the add-on cannot start Xray or open local ports by itself
(Firefox extensions have no such API). The helper is a Python 3.10+ native
messaging host that downloads the user's subscription, writes an Xray config,
starts Xray detached and exposes one localhost SOCKS port per profile. Without
the helper the add-on shows a setup screen with a link to the install guide.
The helper is open source in the same repository: host/tabhaze_host.py,
install.py, host/install.sh, host/install.ps1.

Permissions:
- proxy: routes selected tabs through the local SOCKS port (proxy.onRequest).
- nativeMessaging: talks to the local helper.
- storage: stores subscriptions, rules, preferences and history locally.
- tabs: reads the tab URL/origin to keep assignments valid and show the badge.
- alarms: periodic subscription refresh (manual/6h/12h/daily/weekly).
- notifications: optional alerts when Xray fails or a refresh fails; can be
  disabled in settings and contain no keys or URLs.

No telemetry, no remote code, no analytics. Keys never leave the machine.
Source code is unminified: https://github.com/Tochki/Tabhaze
Installation guide: https://github.com/Tochki/Tabhaze/wiki/Installation
Privacy policy: https://github.com/Tochki/Tabhaze/blob/main/PRIVACY.md

Test plan:
1. Install the helper: python3 install.py (Linux/macOS) or python install.py
   (Windows), or run install_gui.py.
2. Load the add-on, open Settings, paste a VLESS/VMess subscription URL, press
   "Save and refresh".
3. Pick a country for a tab in the popup and verify the exit IP at
   https://ipinfo.io.
4. Optional: Settings → Diagnostics → "Run diagnostics" and "Check WebRTC".
5. Optional: choose a different subscription or add a single vless:// key.
```

## Описание для карточки (RU)

Tabhaze — VPN на отдельные вкладки Firefox со своей подпиской. Каждая вкладка
получает свою страну, остальной браузер идёт напрямую. Поддерживаются
VLESS/Reality, VMess, Trojan, Shadowsocks, несколько подписок, одиночные ключи,
правила по доменам, диагностика, история пинга, резервные копии и темы.

Нужен локальный хелпер (Python + Xray) — установка в один шаг:
https://github.com/Tochki/Tabhaze/wiki/Installation-RU

Ключи и подписки не покидают ваш компьютер. Без телеметрии и рекламы.

## Описание для карточки (EN)

Tabhaze is a per-tab VPN for Firefox with your own subscription. Each tab gets
its own country while the rest of the browser goes direct. Supports
VLESS/Reality, VMess, Trojan, Shadowsocks, multiple subscriptions, single keys,
domain rules, diagnostics, latency history, backups and themes.

A small local helper (Python + Xray) is required — one-step install:
https://github.com/Tochki/Tabhaze/wiki/Installation

Keys stay on your machine. No telemetry, no ads.
