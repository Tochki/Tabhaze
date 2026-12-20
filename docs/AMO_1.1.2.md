# AMO 1.1.2 — тексты для карточки

## Version notes (RU)

```
Обновление 1.1.2

• Windows: установка в один клик — install.bat (или install-gui.bat)
• Лаунчер хелпера больше не зависит от Python в PATH
• Автоматическая регистрация хелпера для Firefox, Chrome, Edge и Brave
• Настройки на Windows показывают нужную команду, кнопку скачивания и подсказку про SmartScreen
• Исправлен запуск установщика в консоли Windows с не-UTF-8 кодировкой
• Удаление теперь чистит регистрации Chrome/Edge/Brave и автозапуск
```

## Version notes (EN)

```
Update 1.1.2

• Windows: one-click install with install.bat (or install-gui.bat)
• The helper launcher no longer depends on Python being in PATH
• The helper registers for Firefox, Chrome, Edge and Brave automatically
• Windows settings show the right command, a download button and a SmartScreen hint
• Fixed the installer on Windows consoles with non-UTF-8 encoding
• Uninstall now removes Chrome/Edge/Brave registrations and autostart
```

## Notes to reviewer

```
1.1.2 has no new permissions. It is a Windows-focused maintenance update.

Changes:
- Windows install.bat / install-gui.bat / uninstall.bat entry points.
- The native host .bat launcher now calls the same Python that ran the
  installer instead of searching PATH, so it works when Python was installed
  without "Add to Python PATH".
- host/install.sh and host/install.ps1 are wrappers around install.py.
- The setup screen is platform-aware and links to the latest release.
- Chrome/Chromium/Edge/Brave native messaging registration was restored in
  install.py (same helper).
- Uninstall removes those registrations and the autostart entry.
- Fixed Windows console encoding in the installer (cp1252).

No telemetry, no remote code, no new permissions. Permissions are unchanged:
proxy, nativeMessaging, storage, tabs, alarms, notifications.

Test plan:
1. Windows: install Python 3.10+, run install.bat from the release archive;
   confirm the self-test prints the Xray version.
2. Install the add-on from AMO, open Settings and paste a subscription URL;
   press "Save and refresh".
3. Pick a country for a tab and verify the exit IP at https://ipinfo.io.
4. Settings → Diagnostics → "Run diagnostics".
5. Windows: check Settings shows install.bat and the download button when the
   helper is missing.

Source: https://github.com/Tochki/Tabhaze
Guide: https://github.com/Tochki/Tabhaze/wiki/Installation
Privacy: https://github.com/Tochki/Tabhaze/blob/main/PRIVACY.md
```
