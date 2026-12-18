# Browser compatibility

Tabhaze targets Firefox first. A Chrome build exists as a whole-browser
variant (Chrome has no per-tab proxy API). Source: `extension-chrome/`.

| Feature | Firefox 142+ | Chrome/Chromium 116+ |
| --- | --- | --- |
| Per-tab country | ✅ `proxy.onRequest` + `tabId` | ❌ API does not exist |
| Whole-browser country | ✅ (any tab without assignment) | ✅ `chrome.proxy` |
| Fastest (auto) | ✅ | ✅ |
| Domain rules | ✅ | ❌ not implemented in the Chrome build |
| Containers | ⏸ disabled until verified | ❌ |
| Multiple subscriptions | ✅ | ➖ single list of URLs |
| Node favourites / history | ✅ | ❌ |
| Import Xray JSON / share links | ✅ | ❌ |
| Language switch (AUTO/RU/EN) | ✅ | ✅ |
| Diagnostics | ✅ | ➖ basic |
| Native host | ✅ | ✅ (same helper) |

The Chrome build shares `lib.js` and the native host, but uses `chrome.*` APIs
and a service worker.

## Build and test

```bash
cd extension-chrome
zip -r ../dist/tabhaze-chrome.zip .
```

Headless check without Chrome:

```bash
TABHAZE_SUB="https://example.com/sub/xxxx" node docs/harness.chrome.js
```

The harness stubs `chrome.*`, starts the real native host and verifies that
switching a country sets `chrome.proxy` to the matching local SOCKS port.

## Installing the Chrome build locally

1. Install the helper (`python3 install.py`), so the Chrome native messaging
   manifest is registered too.
2. `chrome://extensions` → Developer mode → **Load unpacked** → `extension-chrome`.
3. Open the extension → Settings → paste a subscription → Refresh and apply.
