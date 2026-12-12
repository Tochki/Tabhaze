# Установка на Windows

Нужны Firefox 140+ и Python 3.10+. Проще всего открыть **`START.html`** —
страница сама определит Windows и покажет шаги.

## 1. Python

Скачать с [python.org](https://www.python.org/downloads/windows/) и при установке
поставить галочку **«Add python.exe to PATH»**. Проверить в PowerShell:

```powershell
python --version
```

## 2. Установщик

Из папки проекта:

```powershell
python install.py
```

Скрипт скачает Xray-core в `%LOCALAPPDATA%\Tabhaze`, скопирует хелпер, создаст
`tabhaze-host.bat` и пропишет реестр
`HKCU\Software\Mozilla\NativeMessagingHosts\tabhaze`. Права администратора не нужны.

Альтернатива: `powershell -ExecutionPolicy Bypass -File host\install.ps1`.

## 3. Расширение

Firefox → `about:debugging#/runtime/this-firefox` → **«Загрузить временное
дополнение…»** → `extension\manifest.json`.

Затем иконка Tabhaze → **Настройки** → ссылка на подписку → **«Обновить и
применить»**.

## Если не работает

| Ошибка | Что делать |
| --- | --- |
| `No such native application tabhaze` | Повторить установщик, проверить ключ реестра |
| `'python' is not recognized` | Python не в PATH — переустановить с галочкой |
| `File at path ... does not exist` | Проверить `path` в `%LOCALAPPDATA%\Tabhaze\tabhaze.json` |
| Расширение исчезло после перезапуска | Это временное дополнение; нужна подпись в AMO |

Антивирус может предупредить о `.bat`/PowerShell — это локальный установщик,
код открыт.
