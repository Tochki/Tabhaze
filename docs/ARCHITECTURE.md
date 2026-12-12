# Архитектура

```
┌──────────────────────────── Firefox ────────────────────────────┐
│  popup.js / options.js        background.js                     │
│  выбор страны для вкладки ──> tabProfiles: Map<tabId, profileId>│
│                                     │                           │
│                    proxy.onRequest(details.tabId)               │
│                                     │                           │
│              {type:"socks", port:21027}   {type:"direct"}       │
└─────────────────────────────────────┬───────────────────────────┘
                                      │ localhost SOCKS
┌─────────────────────────────────────▼───────────────────────────┐
│  tabhaze_host.py (native messaging, Python)                      │
│  links.py: vless/vmess/trojan/ss ──> outbounds                  │
│  core.py:  N inbound'ов + routing по inboundTag                 │
│  ~/.cache/tabhaze/xray.json  ──>  xray run -c …                  │
└─────────────────────────────────────┬───────────────────────────┘
                                      │ vless / reality / ws / xhttp …
                                   ваши серверы
```

## Компоненты

| Файл | Роль |
| --- | --- |
| `extension/background.js` | состояние, native messaging, `proxy.onRequest`, бейджи вкладок |
| `extension/lib.js` | чистые функции: разбор подписки, имя/флаг, выбор прокси |
| `extension/popup.*` | выбор страны для текущей вкладки |
| `extension/options.*` | подписка, проверка узлов, диагностика |
| `host/links.py` | share-ссылка → outbound Xray |
| `host/core.py` | outbound'ы + порты → единый конфиг Xray с routing по inboundTag |
| `host/tabhaze_host.py` | native messaging, запуск/перезапуск Xray, проверка узлов |
| `host/hostenv.py` | всё платформенное: пути, процессы, интерфейсы, имена релизов Xray |

## Ключевые решения

**Почему native host, а не всё в расширении.** WebExtension API не даёт
TCP-сокетов; `proxy` умеет только указывать на HTTP/SOCKS-прокси. Поэтому
туннель — отдельный процесс, а расширение остаётся тонким клиентом.

**Почему порт на профиль, а не «переключить один прокси».** `proxy.onRequest`
вызывается на каждый запрос и получает `tabId`. Несколько SOCKS-inbound'ов в
одном Xray позволяют разным вкладкам одновременно ходить через разные страны,
без перезапуска ядра.

**Кроссплатформенность.** Вся ОС-специфика вынесена в `host/hostenv.py`:
пути (`XDG` / `Application Support` / `%LOCALAPPDATA%`), запуск и остановка
процессов (`start_new_session` vs `CREATE_NEW_PROCESS_GROUP`), `pid_alive`
(`os.kill` vs `OpenProcess`), выбор имени релиза Xray, поиск интерфейса
(`ip route` / `route -n get default`). Расширение от ОС не зависит: Firefox
API одинаковый.

**Привязка к интерфейсу.** На Linux сокет пинится через `SO_BINDTODEVICE`
(проверяется без root). На macOS/Windows биндинг Xray не проверяется дёшево,
поэтому там туннель идёт по системному маршруту — расширение работает, но при
включённом системном VPN трафик может проходить через него.

**Почему Xray, а не sing-box.** Ключи из подписок часто используют xHTTP —
это транспорт Xray; sing-box поддерживает его не во всех версиях. Xray также
нативно понимает VLESS+Reality.

**Состояние.** Список профилей и порты — в `storage.local`; привязка
`tabId → profileId` — в `storage.session` (живёт до закрытия браузера, потому что
id вкладок не стабильны между сессиями). Xray запускается detached: закрытие
попапа или выгрузка background-страницы туннель не рвут.

**Идемпотентность.** Хост хэширует конфиг: если набор ключей не изменился и
процесс жив, `apply` переиспользует порты вместо перезапуска.

## Поток данных

1. `refresh` → `fetch(подписка)` → base64/строки → `[{id, name, link}]`.
2. `apply` → native message → парсинг → свободные порты 21000… → `xray.json` →
   `xray run` → ожидание, что порты открылись → `{id: port}`.
3. Клик в попапе → `tabProfiles.set(tabId, id)` → `proxy.onRequest` отдаёт порт.
4. «Проверить узлы» → `curl --proxy socks5h://127.0.0.1:port` параллельно по всем
   портам → IP/ошибка/время.

## Что можно улучшить

- Привязка не к вкладке, а к контейнеру или сайту (в `proxy.onRequest` есть
  `details.url`, `details.cookieStoreId`).
- Автообновление подписки по `alarms`.
- Импорт полного JSON-конфига Xray.
- Windows-хелпер (сейчас установщик — bash).
- Подпись в AMO и постоянная установка без `about:debugging`.
