# Публикация в сторах

Коротко: без аккаунтов и оплаты опубликовать нельзя, но всё, кроме нажатия
кнопок, уже готово. Ниже — что и в каком порядке делать.

## Firefox (addons.mozilla.org) — бесплатно

1. Зарегистрироваться на [addons.mozilla.org](https://addons.mozilla.org/developers/).
2. Создать API-ключи: *Developer Hub → Manage API Keys*.
3. Подписать сборку (unlisted — приватная, listed — публичная):

   ```bash
   npx web-ext sign --source-dir extension --channel=unlisted \
     --api-key=... --api-secret=...
   ```

   Результат — подписанный `.xpi`, его можно ставить навсегда.
4. Для публичной страницы: *Submit a New Add-on* → загрузить тот же архив,
   заполнить описание (ниже), добавить скриншоты 1280×800.
5. В описании обязательно упомянуть: **расширение требует локальный хелпер**
   (native messaging), иначе ревьюер не сможет его проверить. Дайте ссылку на
   GitHub и инструкцию.

## Chrome Web Store — $5 (регистрация разработчика)

1. [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole),
   оплатить единоразовый сбор $5.
2. Собрать архив:

   ```bash
   cd extension-chrome && zip -r ../dist/tabvpn-chrome.zip . && cd ..
   ```

3. *New item* → загрузить zip, заполнить:
   - категория: *Privacy & Security*;
   - язык, описание (ниже);
   - скриншоты 1280×800 (минимум 1) и 640×480;
   - иконка 128×128 (в архиве уже есть).
4. *Privacy practices*: отметить, что данные не собираются; политика —
   `PRIVACY.md` (опубликуйте его на GitHub Pages или в репозитории и дайте URL).
5. *Permissions justification*: `proxy` — выбор прокси для браузера;
   `nativeMessaging` — локальный Xray-хелпер; `tabs` — не используется для
   чтения содержимого.
6. Отправить на ревью (обычно 1–3 дня).

### Про ID расширения

В `extension-chrome/manifest.json` зашит публичный ключ (`key`), поэтому ID
фиксирован: `cpdbbijodliomjlgjpblacgepjmdkokd`. Этот ID уже прописан в
`host/chrome-origins.json` и в установщиках.

Если магазин всё же выдаст другой ID — добавьте его в `host/chrome-origins.json`:

```json
{ "origins": ["chrome-extension://<новый-id>/"] }
```

и переустановите хелпер (`host/install.sh` или `host/install.ps1`).

## Тексты для карточки

**Короткое описание (RU):** Своя VPN-подписка в браузере: страна в один клик,
ключи остаются на вашем компьютере.

**Полное (RU):** Tab VPN подключает вашу личную подписку (VLESS/Reality,
VMess, Trojan, Shadowsocks) прямо в браузере. В Firefox страну можно выбрать
для каждой вкладки отдельно, в Chrome — для всего браузера. Трафик идёт только
из браузера, системные настройки не меняются. Ключи хранятся локально, телеметрии
нет. Требуется локальный хелпер (Xray): ссылка на установку — в репозитории.

**Short (EN):** Your own VPN subscription in the browser: switch countries in one
click, keep keys on your machine.

## Чек-лист перед публикацией

- [ ] Обновить версию в обоих манифестах.
- [ ] `python3 -m unittest discover -s host/tests` — зелёный.
- [ ] `node --test extension/tests/` — зелёный.
- [ ] `npx web-ext lint --source-dir extension` — 0 ошибок.
- [ ] Скриншоты попапа и настроек.
- [ ] Ссылка на политику конфиденциальности.
- [ ] Проверить установку на чистой машине (Linux/Windows/macOS).
