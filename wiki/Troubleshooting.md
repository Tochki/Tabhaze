# Troubleshooting

## “Helper is not installed” / Xray does not start

1. Re-run `python install.py` (Windows) or `python3 install.py`.
2. Check Python: `python --version` (3.10+).
3. Windows: make sure “Add to PATH” was ticked during Python installation.
4. Restart Firefox.
5. Settings → Diagnostics → “Check helper” and “Run diagnostics”.

Logs: **Console** in settings and
`~/.local/share/tabhaze/xray.log` (Linux) or
`%LOCALAPPDATA%\Tabhaze\xray.log` (Windows).

## Firefox refuses to install the add-on

Release Firefox only accepts signed add-ons. Until Tabhaze is on AMO, use
`about:debugging` → “Load Temporary Add-on” or Firefox Developer Edition.

## High latency

- Latency is the real round-trip through the tunnel, not bandwidth.
- Try “Fastest (auto)” or another node.
- Compare with Happ for the same node; values should be close.
- If every node is dead, check Xray in Diagnostics.

## A site does not load in a VPN tab

- Make sure the node is alive (Ping).
- Check domain rules: a “block” rule may match before the profile.
- Read the error in the Console.

## WebRTC leak

Firefox does not proxy WebRTC. Diagnostics shows a public IP if it leaks. Disable
WebRTC: `about:config` → `media.peerconnection.enabled` = `false`.

## Uninstall

```bash
python3 uninstall.py
```

Then remove the add-on in `about:addons`. Autostart is removed by the checkbox in
Diagnostics.
