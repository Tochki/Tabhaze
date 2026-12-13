# Tabhaze 1.1.1 — release notes

Hotfix for 1.1.0.

## GitHub release body

```
Tabhaze 1.1.1 — fixes and small additions on top of 1.1.0.

• Fixed: the auto-refresh interval selector reverted to the previous value after saving
• Fixed: long subscription errors overflowed the sources table (now truncated with a tooltip)
• Added: import single share links (vless://, vmess://, trojan://, ss://)
```

## AMO version notes

```
Fixes: the auto-refresh interval is now saved correctly, and long subscription errors no longer break the sources table. Also adds import of single share links (vless://, vmess://, trojan://, ss://).
```

Russian:

```
Исправления: интервал автообновления теперь сохраняется корректно, длинные ошибки подписок больше не ломают таблицу источников. Добавлен импорт одиночных ключей (vless://, vmess://, trojan://, ss://).
```

## Reviewer notes

Same permissions and behaviour as 1.1.0 (`alarms`, `notifications`). Changes are limited to settings UI strings, the import of user-provided share links and a state serialization fix. Test plan is unchanged: see the 1.1.0 notes.
