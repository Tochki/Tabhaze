# Privacy Policy

Tabhaze does not collect, store or transmit personal data.

## What happens to your data

- The subscription URL, keys and settings are stored **only on your computer**:
  in extension storage and in helper files (`~/.cache/tabhaze/`,
  `%LOCALAPPDATA%\Tabhaze\`, `~/Library/Caches/Tabhaze/`).
- The subscription is downloaded by the helper **directly from the URL you
  provide**. No project servers are involved.
- Browser traffic goes straight to your own VPN servers through local Xray.
- No telemetry, analytics, ads or "home" servers.
- The extension does not read page content: it only chooses a proxy and shows
  the node list.

## Permissions

| Permission | Why |
| --- | --- |
| `proxy` | route traffic through a local SOCKS port |
| `storage` | keep the subscription, nodes and the selected country |
| `tabs` | choose a country for a specific tab |
| `nativeMessaging` | start the local helper with Xray |
| `<all_urls>` | the proxy must apply to any site |

## Removal

`host/uninstall.sh` (Linux/macOS) or `host/uninstall.ps1` (Windows) remove the
helper, Xray and local files. Extension data is removed with the extension.

Questions: open an issue in the repository.
