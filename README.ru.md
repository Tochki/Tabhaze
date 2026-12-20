# Tabhaze

**VPN на отдельные вкладки для Firefox.** Своя подписка (или отдельный ключ),
своя страна для каждой вкладки — остальной браузер идёт напрямую.

![Tabhaze](docs/screenshots/store-popup.png)

[![CI](https://github.com/Tochki/Tabhaze/actions/workflows/ci.yml/badge.svg)](https://github.com/Tochki/Tabhaze/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Firefox 142+](https://img.shields.io/badge/Firefox-142%2B-orange)
[![Firefox Add-ons](https://img.shields.io/amo/v/tabhaze?label=Firefox%20Add-ons)](https://addons.mozilla.org/ru/firefox/addon/tabhaze/)

Tabhaze — то, чего не хватало Firefox: маршрутизация по вкладкам в стиле
[Happ](https://happ.su), но без чужого клиента. Расширение общается с
Xray-core локально и никуда не отправляет ваши ключи.

## Возможности

- **Страна на вкладку** — вкладка получает профиль, всё остальное идёт напрямую.
- **Любая подписка** — VLESS/Reality, VMess, Trojan, Shadowsocks; панели
  скачиваются с User-Agent Happ, поэтому приходят полные конфиги, а не битые
  ссылки.
- **Одиночные ключи** — вставьте `vless://…`, `vmess://…`, `trojan://…` или `ss://…`.
- **Несколько источников** — именованные подписки с приоритетом и статусом.
- **Самый быстрый (авто)** — узел с лучшим измеренным пингом.
- **Kill switch** — назначенная вкладка блокируется при падении Xray, а не
  уходит напрямую.
- **Правила по доменам** — точный / суффикс / маска → профиль, напрямую,
  блокировка, самый быстрый.
- **LAN-исключения** — localhost, приватные сети и свои CIDR-диапазоны всегда
  напрямую.
- **Узлы** — избранное, скрытие, отключение, переименование, история пинга (CSV).
- **Диагностика** — порт, выходной IP, HTTP, IPv4/IPv6, проверка утечки WebRTC,
  обновление Xray.
- **Резервные копии** — экспорт/импорт с контрольной суммой, ключи по желанию.
- **Кастомизация** — тема AUTO/светлая/тёмная, шесть акцентных цветов.
- **Интерфейс RU/EN** — AUTO подстраивается под Firefox или вручную.
- **Без телеметрии** — всё работает на вашем компьютере.

| Попап | Настройки |
| --- | --- |
| ![Попап](docs/screenshots/popup.png) | ![Настройки](docs/screenshots/options.png) |

Ещё скриншоты: [маршрутизация](docs/screenshots/routing.png),
[кастомизация](docs/screenshots/customization.png),
[консоль](docs/screenshots/console.png), [светлая тема](docs/screenshots/popup-light.png).

## Требования

- Firefox **142 или новее**.
- Python **3.10+**.
- Xray-core — установщик скачает его сам (с проверкой SHA-256).
- Windows 10/11, macOS 12+ или современный Linux.

## Установка

Расширению нужен небольшой локальный хелпер: расширения Firefox не могут сами
запускать Xray и открывать локальные порты. Хелпер ставится один раз.

**Подробные гайды:** [Установка (RU)](https://github.com/Tochki/Tabhaze/wiki/Installation-RU) ·
[Installation (EN)](https://github.com/Tochki/Tabhaze/wiki/Installation)

### Windows

1. Установите [Python 3.10+](https://www.python.org/downloads/windows/) и
   отметьте **«Add python.exe to PATH»**.
2. Скачайте `tabhaze-1.1.2.zip` из
   [Releases](https://github.com/Tochki/Tabhaze/releases), распакуйте.
3. **Дважды щёлкните `install.bat`.** Он найдёт Python, скачает Xray, проверит
   SHA-256, зарегистрирует хелпер для Firefox/Chrome/Edge/Brave и выполнит
   самопроверку. Если появится SmartScreen — «Подробнее» → «Выполнить в любом случае».

   Хотите окно? Запустите `install-gui.bat` и нажмите **Install**.
   Запасной вариант в терминале: `python install.py`.
4. Установите расширение из
   [Firefox Add-ons](https://addons.mozilla.org/ru/firefox/addon/tabhaze/) →
   **Add to Firefox**. Для разработки можно вместо этого загрузить
   `extension/manifest.json` через `about:debugging` → **This Firefox** →
   **Load Temporary Add-on**.
5. Откройте попап: вставьте подписку, нажмите **«Сохранить и обновить»**,
   выберите страну для вкладки.

### macOS / Linux

```bash
python3 install.py
# оконный установщик: python3 install_gui.py
# автозапуск Xray: python3 install.py --autostart
```

Дальше — как выше. Установщик регистрирует native messaging host и проверяет,
что Xray запускается.

> Tabhaze опубликован в [Firefox Add-ons](https://addons.mozilla.org/ru/firefox/addon/tabhaze/)
> и оттуда ставится навсегда. Временные дополнения из `about:debugging`
> исчезают после перезапуска Firefox; для неподписанных сборок при разработке
> используйте Firefox Developer Edition с `xpinstall.signatures.required = false`.
>
> Если Firefox пишет «дополнение повреждено», скопируйте папку `extension` в путь
> без кириллицы (например, `cp -r extension ~/tabhaze-extension`) и загрузите
> `manifest.json` оттуда. Подробнее:
> [Решение проблем](https://github.com/Tochki/Tabhaze/wiki/Troubleshooting-RU).

## Первый запуск

1. Откройте попап → **Настройки**.
2. **«Подписки и ключи»** → вставьте ссылку подписки → **«Сохранить и обновить»**.
3. В попапе выберите страну для текущей вкладки или **«Самый быстрый (авто)»**.
4. Проверьте выходной IP в **«Диагностике»** или на [ipinfo.io](https://ipinfo.io).

Маршрутизация: [Маршрутизация (RU)](https://github.com/Tochki/Tabhaze/wiki/Routing-RU) ·
[Routing (EN)](https://github.com/Tochki/Tabhaze/wiki/Routing).

## Chrome (весь браузер)

В Chrome нет API для прокси на отдельную вкладку, поэтому Chrome-версия
переключает страну для **всего браузера**. Хелпер тот же; поддерживаются
подписка, «самый быстрый (авто)» и язык AUTO/RU/EN.

1. Повторите установку (`python3 install.py` / `python install.py`), чтобы
   зарегистрировать Chrome native messaging host.
2. `chrome://extensions` → режим разработчика → **«Загрузить распакованное»**
   → папка `extension-chrome`.
3. Попап → Настройки → вставьте подписку.

Матрица возможностей и ограничения: [docs/BROWSERS.md](docs/BROWSERS.md).

## Как это работает

```
Вкладка Firefox ──proxy.onRequest──▶ 127.0.0.1:21xxx (SOCKS)
                                            │
                                     Xray-core (входящий на профиль)
                                            │
                                       ваш сервер
```

Хелпер скачивает подписки, собирает конфиг Xray с отдельным локальным SOCKS-
входящим на каждый профиль и запускает Xray отдельным процессом. Расширение
возвращает нужный порт для каждой вкладки. Подробнее —
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Безопасность и приватность

- Ключи и подписки хранятся в `storage.local` и в каталоге хелпера (права `0600`).
- В ошибках интерфейса и консоли токены замаскированы.
- Никакой аналитики, аккаунтов и удалённого кода.
- Хелпер слушает только `127.0.0.1`.

Читайте [PRIVACY.md](PRIVACY.md).

## Ограничения

- Маршрутизация по вкладкам есть только в Firefox; Chrome/Edge не поддерживаются.
- Контейнеры реализованы, но отключены (`CONTAINERS_ENABLED = false`) до проверки
  в реальном Firefox.
- Firefox не проксирует WebRTC; диагностика умеет проверять утечки.
- Android не поддерживается.

## Разработка

```bash
python3 -m unittest discover -s host/tests
node --test "extension/tests/*.test.js"
npx web-ext lint --source-dir extension
python3 install.py            # установить/обновить хелпер
node docs/harness.example.js  # e2e без Firefox (нужна TABHAZE_SUB)
```

Структура: `extension/` — расширение, `host/` — native host и сборка конфига
Xray, `docs/` — архитектура и скриншоты, `tools/` — помощники CI. См.
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Ссылки

- [Вики](https://github.com/Tochki/Tabhaze/wiki) — установка, маршрутизация, FAQ
- [Релизы](https://github.com/Tochki/Tabhaze/releases)
- [Changelog](CHANGELOG.md)
- [Приватность](PRIVACY.md)
- [Архитектура](docs/ARCHITECTURE.md)

## Лицензия

MIT — см. [LICENSE](LICENSE).
