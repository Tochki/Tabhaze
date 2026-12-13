# Installation

Tabhaze has two parts:

1. **Firefox add-on** — the UI and per-tab country selection.
2. **Local helper** — downloads Xray, keeps local SOCKS ports and runs the
   connections. The add-on does not work without it.

## Requirements

- Firefox 142+ (Windows 10/11, macOS 12+, Linux).
- Python 3.10+.
- ~30 MB for Xray and network access for the first install.

## Windows

### 1. Python

Install Python 3.10+ from [python.org](https://www.python.org/downloads/windows/)
and tick **“Add python.exe to PATH”**. Check with `python --version`.

### 2. Helper

1. Download `tabhaze-1.1.0.zip` from
   [Releases](https://github.com/Tochki/Tabhaze/releases).
2. Unpack it (for example to `C:\Users\You\Tabhaze`).
3. Right-click the folder → **“Open in Terminal”**.
4. Run:

   ```bat
   python install.py
   ```

   Or run `install_gui.py` and press **Install** — the same thing in a window.

The installer downloads Xray, verifies its SHA-256, registers the native
messaging host and checks that Xray starts. **No administrator rights needed.**

### 3. Add-on

**A — Firefox Add-ons (AMO).** Once published, press “Add to Firefox”. On first
install the add-on opens this page automatically.

**B — Temporary add-on (before AMO):**

1. Open `about:debugging#/runtime/this-firefox`.
2. **“Load Temporary Add-on…”**.
3. Select `extension/manifest.json`.
4. It lives until Firefox restarts.

> Release Firefox does not keep unsigned add-ons permanently.

### 4. First run

1. Tabhaze icon → **Settings**.
2. **Subscriptions and keys** → paste a subscription URL → **Save and refresh**.
3. Open the popup and pick a country or **Fastest (auto)**.

## macOS

```bash
cd ~/Downloads/Tabhaze
python3 install.py
# GUI: python3 install_gui.py
```

If macOS blocks it, allow it in System Settings → Privacy & Security. Load the
add-on from AMO or `about:debugging`.

## Linux

```bash
cd ~/Downloads/Tabhaze
python3 install.py
```

Then AMO or `about:debugging`. Xray is bound to the active network interface
(e.g. `wlan0`) for stable routing.

## Xray autostart

```bash
python3 install.py --autostart
```

Or use **Settings → Diagnostics → “Start Xray when the system starts”**. The
helper itself is still started by Firefox on demand.

## Update

Download the new `tabhaze-*.zip` and run `python install.py` again. The old Xray
binary is backed up; settings and subscriptions are kept.

## Uninstall

```bash
python3 uninstall.py     # or host/uninstall.sh / host/uninstall.ps1
```

Then remove the add-on in `about:addons`.
