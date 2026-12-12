# Установка на Windows

Что понадобится: Firefox 140+, Python 3.10+ и этот проект целиком (не только
`.xpi`).

## 1. Python

Скачать с [python.org](https://www.python.org/downloads/windows/) и при установке
поставить галочку **«Add python.exe to PATH»**. Проверить в PowerShell:

```powershell
python --version
```

## 2. Хелпер

Из папки проекта:

```powershell
powershell -ExecutionPolicy Bypass -File host\install.ps1
```

Скрипт скачает Xray-core в `%LOCALAPPDATA%\TabVPN`, скопирует хелпер, создаст
`tabvpn-host.bat` и пропишет реестр
`HKCU\Software\Mozilla\NativeMessagingHosts\tabvpn`. Прав администратора не нужно.

## 3. Расширение

Firefox → `about:debugging#/runtime/this-firefox` → **«Загрузить временное
дополнение…»** → `extension\manifest.json`.

Затем иконка Tab VPN → **Настройки** → ссылка на подписку → **«Обновить и
применить»**.

## Если не работает

| Ошибка | Что делать |
| --- | --- |
| `No such native application tabvpn` | Проверить ключ реестра и что `tabvpn.json` существует |
| `'python' is not recognized` | Python не в PATH — переустановить с галочкой |
| `File at path ... does not exist` | Проверить `path` в `%LOCALAPPDATA%\TabVPN\tabvpn.json` |
| Расширение исчезло после перезапуска | Это временное дополнение; подпишите в AMO для постоянной установки |

Дополнительно: антивирус может предупредить о `.bat`/PowerShell-скрипте — это
локальный установщик без сетевой активности, код открыт.
