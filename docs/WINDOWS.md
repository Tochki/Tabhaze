# Установка на Windows

Нужны Windows 10/11, Firefox 142+ и Python 3.10+. Проще всего открыть
**`START.html`** — страница сама определит ОС и покажет нужные шаги.

## 1. Python

Скачайте с [python.org](https://www.python.org/downloads/windows/) и при установке
поставьте галочку **«Add python.exe to PATH»**. Проверьте в терминале:

```powershell
python --version
```

## 2. Хелпер

1. Скачайте `tabhaze-1.1.2.zip` со страницы
   [Releases](https://github.com/Tochki/Tabhaze/releases) и распакуйте.
2. **Дважды щёлкните `install.bat`.** Он найдёт Python, скачает Xray, проверит
   SHA-256, зарегистрирует native messaging для Firefox, Chrome, Edge и Brave
   и выполнит самопроверку.
3. Если появилось окно SmartScreen: «Подробнее» → «Выполнить в любом случае».

Оконный установщик: `install-gui.bat`. Запасной вариант в PowerShell:

```powershell
python install.py
```

Файлы устанавливаются в `%LOCALAPPDATA%\Tabhaze`, права администратора не нужны.
Скрипт создаёт `%LOCALAPPDATA%\Tabhaze\tabhaze-host.bat`, который вызывает тот
Python, которым запускался установщик (не зависит от PATH).

## 3. Расширение

- **Firefox:** установите из [AMO](https://addons.mozilla.org/ru/firefox/addon/tabhaze/).
- **Chrome/Edge/Brave:** `chrome://extensions` (или `edge://extensions`) → режим
  разработчика → «Загрузить распакованное» → папка `extension-chrome`.
- **Временная установка Firefox для разработки:** `about:debugging` →
  «Загрузить временное дополнение» → `extension\manifest.json`.

Затем иконка Tabhaze → **Настройки** → ссылка на подписку → **«Сохранить и
обновить»**.

## Chrome и Edge

`install.bat` регистрирует хелпер и для Chromium-браузеров (Chrome, Chromium,
Brave, Edge). В Chrome страна действует на весь браузер: API для отдельных
вкладок там нет.

## Автозапуск Xray

Настройки → Диагностика → «Запускать Xray при старте системы» или:

```powershell
python install.py --autostart
```

## Если не работает

| Ошибка | Что делать |
| --- | --- |
| `No such native application tabhaze` | Повторите `install.bat`, проверьте ключ `HKCU\Software\Mozilla\NativeMessagingHosts\tabhaze` |
| `'python' is not recognized` | Python не в PATH — переустановите с галочкой «Add to PATH» |
| `File at path ... does not exist` | Проверьте `path` в `%LOCALAPPDATA%\Tabhaze\tabhaze.json` |
| Расширение исчезло после перезапуска | Это временное дополнение из `about:debugging`; ставьте версию из AMO |
| Хелпер не отвечает | Настройки → Консоль; лог лежит в `%LOCALAPPDATA%\Tabhaze\xray.log` |

Антивирус и SmartScreen могут предупредить о `.bat` — это локальный установщик,
его код открыт в репозитории. Удаление: `uninstall.bat` или
`powershell -ExecutionPolicy Bypass -File host\uninstall.ps1`.
