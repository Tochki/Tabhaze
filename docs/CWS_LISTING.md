# Chrome Web Store: тексты для карточки

## Важно до оплаты

- Взнос $5 платится **один раз** в Developer Dashboard
  (https://chrome.google.com/webstore/devconsole) и привязан к аккаунту Google,
  а не к расширению.
- Не передавайте сервису пароль Google и коды 2FA. Оплата должна проходить
  либо через виртуальную карту, которую вы сами вводите в Google Payments,
  либо через выставленный вам счёт/ссылку. Если просят доступ к почте или
  аккаунту — это риск блокировки.
- Сохраните чек и скриншот оплаты.

## Name

Tabhaze — per-tab VPN for Firefox? No. For Chrome the name is simply:

`Tabhaze`

## Summary (до 132 символов)

RU: `Своя VPN-подписка: выберите страну для браузера. Локальный Xray, без системного VPN и телеметрии.`

EN: `Your own VPN subscription: choose a country for the whole browser. Local Xray, no system VPN, no telemetry.`

## Description (RU)

```
Tabhaze подключает вашу VPN-подписку (VLESS/Reality, VMess, Trojan,
Shadowsocks) прямо в Chrome и переключает страну для всего браузера.
Это не системный VPN.

• Свой SOCKS-прокси через Xray-core
• Своя подписка или отдельные ключи vless://, vmess://, trojan://, ss://
• «Самый быстрый (авто)» и ручной выбор страны
• Пинг узлов
• Интерфейс RU/EN

Внимание: в Chrome нет прокси на отдельную вкладку — страна действует на весь
браузер. Для маршрутизации по вкладкам используйте Tabhaze для Firefox.

Нужен локальный хелпер (Python 3.10+ и Xray-core): расширения Chrome не могут
запускать Xray и открывать локальные порты сами. Установка:
https://github.com/Tochki/Tabhaze/wiki/Installation-RU

Исходный код: https://github.com/Tochki/Tabhaze
```

## Description (EN)

```
Tabhaze connects your VPN subscription (VLESS/Reality, VMess, Trojan,
Shadowsocks) directly in Chrome and switches the country for the whole browser.
It is not a system VPN.

• Local SOCKS proxy via Xray-core
• Your own subscription or single keys: vless://, vmess://, trojan://, ss://
• Fastest (auto) and manual country selection
• Node latency test
• RU/EN interface

Note: Chrome has no per-tab proxy API, so the country applies to the whole
browser. For per-tab routing use Tabhaze for Firefox.

A local helper (Python 3.10+ and Xray-core) is required: Chrome extensions
cannot start Xray or open local ports themselves. Install:
https://github.com/Tochki/Tabhaze/wiki/Installation

Source code: https://github.com/Tochki/Tabhaze
```

## Single purpose

`Route Chrome traffic through a user-provided VPN subscription via a local Xray-core helper.`

## Permissions justification

- `proxy` — route browser traffic through the local SOCKS port chosen by the user.
- `storage` — store the subscription, selected country and preferences locally.
- `tabs` — show the selected state and allow the popup to open options.
- `nativeMessaging` — start and command the local Xray helper.
- `host_permissions: <all_urls>` — the background may fetch the user's
  subscription URL directly when the helper cannot do it; no other network
  access is performed by the extension.

## Privacy practices

- Does not collect or sell user data.
- Does not collect browsing history.
- Keys and subscriptions are stored locally only.
- No remote code, no analytics.
- Privacy policy: https://github.com/Tochki/Tabhaze/blob/main/PRIVACY.md

## Reviewer test instructions

```
The extension requires a free local helper (Python 3.10+ and Xray-core).
1. Download the source from https://github.com/Tochki/Tabhaze (Releases).
2. Run: python3 install.py (Linux/macOS) or python install.py (Windows).
   This also registers the Chrome native messaging host.
3. Load extension-chrome via chrome://extensions → Developer mode → Load unpacked.
4. Open the popup → Settings → paste any VLESS/VMess subscription URL → Save.
5. Pick a country and verify the exit IP at https://ipinfo.io.
Without the helper the popup shows a setup screen instead of failing silently.
```

## Screenshots

- `docs/screenshots/store-popup.png` (1280×800) — обложка; для CWS нужны
  скриншоты 1280×800 или 640×400. Можно использовать popup/options, но
  подготовить версию для Chrome-попапа стоит отдельно (в нём нет per-tab).
