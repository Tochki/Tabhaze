# Разработка и тесты

## CI

`.github/workflows/ci.yml` гоняет `unittest` и `node --test` на Ubuntu, macOS и
Windows, плюс `web-ext lint` на Ubuntu. Релизный workflow собирает zip по тегу
`v*`.

## Быстрый старт

```bash
python3 -m unittest discover -s host/tests -v
node --test "extension/tests/*.test.js"
npx web-ext lint --source-dir extension
```

## Тест без Firefox

`docs/harness.example.js` — пример стенда: он подменяет `browser.*`, загружает
`lib.js` + `background.js` в `vm`, поднимает настоящий native host и проверяет,
что вкладка получает SOCKS-порт, а соседняя — `direct`.

```bash
cp docs/harness.example.js /tmp/harness.js
HOME=/tmp/tabhaze-home bash host/install.sh      # изолированный HOME
TABHAZE_SUB="https://example.com/sub/xxxx" node /tmp/harness.js
```

Стенд печатает выбранный профиль, объект прокси для двух вкладок и страну
выхода, полученную через `curl --proxy socks5h://…`.

## Ручная проверка в Firefox

```bash
web-ext run --source-dir extension
```

или `about:debugging#/runtime/this-firefox` → «Загрузить временное дополнение».

Полезные места:

- `about:debugging` → «Инспектировать» у расширения — консоль background-страницы.
- `about:config` → `network.proxy.type` не трогаем: расширение управляет
  прокси через API, глобальные настройки остаются как были.
- Если вкладки не ходят через VPN: «Настройки» → «Проверить хелпер» и
  `~/.cache/tabhaze/xray.log`.

## Структура

```
extension/   манифест, background, popup, options, тесты lib.js
host/        links.py, core.py, tabhaze_host.py, install.sh, тесты
docs/        архитектура, этот файл, пример подписки, пример стенда
```

## Соглашения

- Python: стандартная библиотека, без зависимостей.
- JS: без сборщика, `browser.*` (Firefox), MV3 с event page.
- Секреты в репозиторий не попадают: только `docs/example-sub.txt` с фейками.
