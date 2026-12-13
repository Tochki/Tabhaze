#!/usr/bin/env python3
"""Tabhaze native messaging host (Linux, macOS, Windows).

The Firefox extension talks to this process over native messaging. The host
turns subscription data into Xray outbounds, runs Xray detached with one
localhost SOCKS port per profile, and measures per-node latency.

Nothing is sent anywhere: subscriptions, keys, config and logs stay local.
"""

from __future__ import annotations

import copy
import hashlib
import json
import os
import re
import shutil
import tempfile
import zipfile
import struct
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))

import core  # noqa: E402
import hostenv as env  # noqa: E402
import links  # noqa: E402

APP = "tabhaze"
DATA_DIR = env.data_dir()
STATE_DIR = env.state_dir()
CONFIG_PATH = STATE_DIR / "xray.json"
STATE_PATH = STATE_DIR / "state.json"
LOG_PATH = STATE_DIR / "xray.log"
START_TIMEOUT = 10.0
CLIENT_UA = "Happ/4.8.17"  # panels return full Xray configs to known clients

LATENCY_URLS = (
    "https://www.gstatic.com/generate_204",
    "https://cp.cloudflare.com/generate_204",
)

# Plain HTTP (no TLS) endpoints: time_connect is a much cleaner RTT estimate.
PROBE_URLS = (
    "http://cp.cloudflare.com/generate_204",
    "http://connectivitycheck.gstatic.com/generate_204",
)


def parse_curl_timing(output: str):
    """Parse the last line produced by --write-out '%{http_code} %{time_connect} %{time_total}'."""
    for line in reversed((output or "").strip().splitlines()):
        parts = line.split()
        if len(parts) != 3 or not parts[0].isdigit():
            continue
        try:
            return int(parts[0]), float(parts[1]), float(parts[2])
        except ValueError:
            continue
    return None


URL_PATTERN = re.compile(r"https?://[^\s'\"]+")


def mask_secrets(text: str) -> str:
    """Hide subscription tokens and credentials before showing text to users."""

    def replace(match: re.Match[str]) -> str:
        url = match.group(0)
        try:
            parts = urlsplit(url)
        except ValueError:
            return "<url>"
        host = parts.hostname or "<url>"
        return f"{parts.scheme}://{host}/…"

    return URL_PATTERN.sub(replace, text)


def log(message: str) -> None:
    print(f"[{APP}] {message}", file=sys.stderr, flush=True)


# --------------------------------------------------------------------- state

def read_json(path: Path) -> dict[str, Any]:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def write_json(path: Path, payload: dict[str, Any], private: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    if private:
        try:
            import os

            os.chmod(tmp, 0o600)
        except OSError:
            pass
    tmp.replace(path)


def tail(path: Path, limit: int) -> str:
    try:
        return path.read_bytes()[-limit:].decode("utf-8", "replace").strip()
    except OSError:
        return ""


# ------------------------------------------------------------------- network

def fetch_subscription(url: str, ua: str = CLIENT_UA) -> dict[str, Any]:
    """Download a subscription directly, bypassing the browser's proxy stack."""
    if not url.lower().startswith(("http://", "https://")):
        return {"ok": False, "error": "an http(s) URL is required"}

    last_error = "could not download the subscription"
    curl = env.curl_binary()

    if curl:
        attempts: list[list[str]] = [[curl, "-fsSL", "--max-time", "8", "-A", ua, url]]
        for interface in env.physical_interfaces()[:2]:
            attempts.append(
                [curl, "-fsSL", "--max-time", "12", "--interface", interface, "-A", ua, url]
            )
        ip = env.local_ipv4()
        if ip:
            attempts.append([curl, "-fsSL", "--max-time", "12", "--interface", ip, "-A", ua, url])

        for command in attempts:
            try:
                result = subprocess.run(command, capture_output=True, timeout=25)
                if result.returncode == 0:
                    return {"ok": True, "body": result.stdout.decode("utf-8", "replace")}
                last_error = (result.stderr or b"").decode("utf-8", "replace").strip()[:200]
            except (subprocess.TimeoutExpired, OSError) as exc:
                last_error = str(exc)[:200]
        return {"ok": False, "error": mask_secrets(last_error)}

    request = urllib.request.Request(url, headers={"User-Agent": ua})
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            body = response.read(4 * 1024 * 1024).decode("utf-8", "replace")
        return {"ok": True, "body": body}
    except Exception as exc:  # noqa: BLE001 - surfaced to the UI
        return {"ok": False, "error": mask_secrets(str(exc))[:200]}


OUTBOUND_ALLOWED_KEYS = {"protocol", "settings", "streamSettings", "tag", "sendThrough", "mux"}
SUPPORTED_PROTOCOLS = {"vless", "vmess", "trojan", "shadowsocks"}


def add_keys(text: str) -> dict[str, Any]:
    """Parse one or more share links (vless://, vmess://, trojan://, ss://)."""
    lines = [line.strip() for line in str(text or "").splitlines() if line.strip()]
    if not lines:
        return {"ok": False, "error": "no links provided"}

    profiles: list[dict[str, Any]] = []
    errors: list[str] = []
    for index, line in enumerate(lines, start=1):
        try:
            profile = links.parse_link(line, fallback_name=f"Key {index}")
        except (links.LinkError, ValueError) as exc:
            errors.append(f"line {index}: {exc}")
            continue
        key = hashlib.sha256(json.dumps(profile["outbound"], sort_keys=True).encode()).hexdigest()[:12]
        profiles.append({"key": key, "name": profile["name"], "outbound": profile["outbound"]})

    if not profiles:
        return {"ok": False, "error": "; ".join(errors)}
    return {"ok": True, "profiles": profiles, "errors": errors}


def import_json_config(raw: str, name: str = "") -> dict[str, Any]:
    """Validate a user-supplied Xray JSON and extract safe outbounds."""
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        return {"ok": False, "error": f"invalid JSON: {exc.msg} (line {exc.lineno})"}

    warnings: list[str] = []
    if isinstance(data, dict):
        if "inbounds" in data:
            warnings.append("inbounds are ignored")
        if "routing" in data:
            warnings.append("routing rules are ignored")
        outbounds = data.get("outbounds")
    elif isinstance(data, list):
        outbounds = data
    else:
        return {"ok": False, "error": "expected an object with outbounds or a list of outbounds"}

    if not isinstance(outbounds, list) or not outbounds:
        return {"ok": False, "error": "no outbounds found"}

    profiles: list[dict[str, Any]] = []
    skipped: list[str] = []
    for index, item in enumerate(outbounds, start=1):
        if not isinstance(item, dict):
            return {"ok": False, "error": f"outbound #{index} is not an object"}
        protocol = item.get("protocol")
        if protocol not in SUPPORTED_PROTOCOLS:
            skipped.append(f"outbound #{index}: unsupported protocol {protocol!r}")
            continue
        extra_keys = set(item) - OUTBOUND_ALLOWED_KEYS
        if extra_keys:
            return {
                "ok": False,
                "error": f"outbound #{index}: unsupported field(s): {', '.join(sorted(extra_keys))}",
            }
        if not isinstance(item.get("settings"), dict):
            return {"ok": False, "error": f"outbound #{index}: settings must be an object"}
        outbound = copy.deepcopy(item)
        tag = str(outbound.pop("tag", "")).strip()
        profile_name = name.strip() or tag or f"Imported {index}"
        key = hashlib.sha256(json.dumps(outbound, sort_keys=True).encode()).hexdigest()[:12]
        profiles.append({"key": key, "name": profile_name, "outbound": outbound})

    if not profiles:
        detail = "; ".join(skipped) if skipped else "no supported outbounds"
        return {"ok": False, "error": detail}

    if skipped:
        warnings.extend(skipped)
    return {"ok": True, "profiles": profiles, "warnings": warnings}


def parse_payload(body: str) -> list[dict[str, Any]]:
    """Turn a subscription body into [{key, name, outbound}].

    Panels often serve full Xray configs (a JSON array) to known clients such as
    Happ, and a stripped-down link list to everyone else. Full configs are much
    more reliable, so they are preferred when present.
    """
    text = body.strip()
    if text.startswith("["):
        try:
            entries = json.loads(text)
        except json.JSONDecodeError:
            entries = None
        if isinstance(entries, list):
            parsed: list[dict[str, Any]] = []
            for entry in entries:
                if not isinstance(entry, dict):
                    continue
                name = str(entry.get("remarks") or "Server").strip()
                outbounds = [item for item in entry.get("outbounds") or [] if isinstance(item, dict)]
                proxy = next((item for item in outbounds if item.get("tag") == "proxy"), None)
                if proxy is None:
                    proxy = next(
                        (
                            item
                            for item in outbounds
                            if item.get("protocol") in {"vless", "vmess", "trojan", "shadowsocks"}
                        ),
                        None,
                    )
                if proxy is None:
                    continue
                outbound = copy.deepcopy(proxy)
                outbound.pop("tag", None)
                key = hashlib.sha256(json.dumps(outbound, sort_keys=True).encode()).hexdigest()[:12]
                parsed.append({"key": key, "name": name, "outbound": outbound})
            if parsed:
                return parsed

    result: list[dict[str, Any]] = []
    try:
        link_profiles = links.parse_subscription(body)
    except (links.LinkError, ValueError):
        return []
    for profile in link_profiles:
        key = hashlib.sha256(profile["link"].encode()).hexdigest()[:12]
        result.append({"key": key, "name": profile["name"], "outbound": profile["outbound"]})
    return result


def fetch_profiles(url: str) -> dict[str, Any]:
    fetched = fetch_subscription(url)
    if not fetched.get("ok"):
        return fetched
    try:
        parsed = parse_payload(fetched["body"])
    except (links.LinkError, ValueError) as exc:
        return {"ok": False, "error": str(exc)[:200]}
    if not parsed:
        return {"ok": False, "error": "no keys in the response"}
    return {"ok": True, "profiles": parsed}


# ------------------------------------------------------------------ xray run

def stop_core(state: dict[str, Any]) -> None:
    pids = [int(pid) for pid in state.get("pids", [])]
    for pid in pids:
        env.terminate(pid)
    deadline = time.time() + 3
    while time.time() < deadline and any(env.pid_alive(pid) for pid in pids):
        time.sleep(0.05)
    for pid in pids:
        env.terminate(pid, force=True)


def wait_ready(ports: list[int], process: subprocess.Popen[bytes]) -> None:
    import socket

    deadline = time.time() + START_TIMEOUT
    pending = set(ports)
    while time.time() < deadline:
        if process.poll() is not None:
            raise RuntimeError("Xray exited during startup: " + tail(LOG_PATH, 800))
        for port in list(pending):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.settimeout(0.2)
                if sock.connect_ex(("127.0.0.1", port)) == 0:
                    pending.discard(port)
        if not pending:
            return
        time.sleep(0.1)
    raise RuntimeError(f"Xray did not open ports {sorted(pending)}: " + tail(LOG_PATH, 800))


def apply_profiles(raw_profiles: list[dict[str, Any]]) -> dict[str, Any]:
    parsed: list[dict[str, Any]] = []
    skipped: list[dict[str, str]] = []

    for item in raw_profiles:
        name = str(item.get("name") or "Server")
        if isinstance(item.get("outbound"), dict):
            parsed.append(
                {
                    "id": str(item.get("id") or item.get("key") or hashlib.sha256(name.encode()).hexdigest()[:10]),
                    "name": name,
                    "link": str(item.get("link") or ""),
                    "outbound": copy.deepcopy(item["outbound"]),
                }
            )
            continue
        try:
            profile = links.parse_link(str(item.get("link", "")), fallback_name=name)
        except (links.LinkError, ValueError) as exc:
            skipped.append({"name": name, "error": str(exc)})
            continue
        parsed.append(
            {
                "id": str(item.get("id") or hashlib.sha256(profile["link"].encode()).hexdigest()[:10]),
                "name": profile["name"],
                "link": profile["link"],
                "outbound": profile["outbound"],
            }
        )

    state = read_json(STATE_PATH)
    if not parsed:
        stop_core(state)
        write_json(STATE_PATH, {"pids": [], "ports": {}, "profiles": [], "hash": ""}, private=True)
        return {"ok": True, "profiles": [], "skipped": skipped}

    interface = env.bindable_interface()
    config = core.build_config(parsed, core.allocate_ports(len(parsed)), interface=interface)
    digest = hashlib.sha256(json.dumps(config, sort_keys=True).encode()).hexdigest()

    if (
        state.get("hash") == digest
        and state.get("pids")
        and all(env.pid_alive(int(pid)) for pid in state["pids"])
    ):
        ports = {profile["id"]: state["ports"][profile["id"]] for profile in parsed}
        return {
            "ok": True,
            "profiles": [{"id": p["id"], "name": p["name"], "port": ports[p["id"]]} for p in parsed],
            "skipped": skipped,
            "reused": True,
        }

    stop_core(state)
    binary = env.xray_binary()
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    write_json(CONFIG_PATH, config, private=True)

    log_file = open(LOG_PATH, "w", encoding="utf-8")
    command = [binary, "run", "-c", str(CONFIG_PATH)]
    try:
        process = subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL,
            stdout=log_file,
            stderr=log_file,
            close_fds=True,
            **env.popen_kwargs(),
        )
    except OSError:
        # Some Windows job objects forbid breakaway; fall back to plain detach.
        process = subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL,
            stdout=log_file,
            stderr=log_file,
            close_fds=True,
            **env.popen_kwargs(breakaway=False),
        )
    log_file.close()

    ports = {p["id"]: inbound["port"] for p, inbound in zip(parsed, config["inbounds"])}
    try:
        wait_ready(list(ports.values()), process)
    except RuntimeError:
        stop_core({"pids": [process.pid]})
        raise

    write_json(
        STATE_PATH,
        {
            "pids": [process.pid],
            "ports": ports,
            "hash": digest,
            "interface": interface,
            "profiles": [{"id": p["id"], "name": p["name"]} for p in parsed],
        },
    )
    return {
        "ok": True,
        "profiles": [{"id": p["id"], "name": p["name"], "port": ports[p["id"]]} for p in parsed],
        "skipped": skipped,
    }


# -------------------------------------------------------------------- tests

def _friendly_curl_error(returncode: int, stderr: str) -> str:
    if returncode == 28:
        return "timeout"
    if returncode in (35, 52, 56):
        return "connection reset"
    if returncode == 7:
        return "no connection"
    if returncode == 60:
        return "TLS error"
    lines = (stderr or "").strip().splitlines()
    return lines[-1][:80] if lines else f"curl error {returncode}"


def probe(port: int) -> dict[str, Any]:
    curl = env.curl_binary()
    if not curl:
        return {"ok": False, "error": "curl not found"}

    null_device = "NUL" if env.IS_WINDOWS else "/dev/null"
    connect_times: list[float] = []
    last_error = "no response"

    for url in PROBE_URLS:
        try:
            result = subprocess.run(
                [
                    curl, "-sS", "-o", null_device,
                    "-w", "\n%{http_code} %{time_connect} %{time_total}",
                    "--max-time", "5",
                    "--proxy", f"socks5h://127.0.0.1:{port}", url,
                ],
                capture_output=True,
                text=True,
                timeout=7,
            )
            timing = parse_curl_timing(result.stdout)
            if result.returncode == 0 and timing and timing[0] in {200, 204}:
                # time_total of a plain HTTP request: remote TCP connect plus
                # one request/response, no TLS handshake.
                connect_times.append(timing[2])
            else:
                last_error = _friendly_curl_error(result.returncode, result.stderr)
        except subprocess.TimeoutExpired:
            last_error = "timeout"
        except OSError as exc:
            last_error = str(exc)[:80]

    if connect_times:
        # Best of the samples: closer to the real round-trip time than a full
        # TLS handshake, especially on distant nodes.
        return {"ok": True, "ms": max(1, int(min(connect_times) * 1000))}

    # Fallback: full HTTPS request (TLS included) when plain HTTP is blocked.
    for url in LATENCY_URLS:
        started = time.time()
        try:
            result = subprocess.run(
                [
                    curl, "-sS", "-o", null_device, "-w", "%{http_code}",
                    "--max-time", "6", "--proxy", f"socks5h://127.0.0.1:{port}", url,
                ],
                capture_output=True,
                text=True,
                timeout=8,
            )
            code = (result.stdout or "").strip()
            if result.returncode == 0 and code in {"204", "200"}:
                return {"ok": True, "ms": int((time.time() - started) * 1000)}
            last_error = _friendly_curl_error(result.returncode, result.stderr)
        except subprocess.TimeoutExpired:
            last_error = "timeout"
        except OSError as exc:
            last_error = str(exc)[:80]
    return {"ok": False, "error": last_error}


def _curl_check(port: int, url: str, timeout: int = 10) -> tuple[bool, str, float]:
    curl = env.curl_binary()
    if not curl:
        return False, "curl not found", 0.0
    started = time.time()
    try:
        result = subprocess.run(
            [curl, "-sS", "--max-time", str(timeout), "--proxy", f"socks5h://127.0.0.1:{port}", url],
            capture_output=True,
            text=True,
            timeout=timeout + 3,
        )
        elapsed = (time.time() - started) * 1000
        if result.returncode == 0:
            return True, (result.stdout or "").strip()[:200], elapsed
        return False, _friendly_curl_error(result.returncode, result.stderr), elapsed
    except (subprocess.TimeoutExpired, OSError) as exc:
        return False, mask_secrets(str(exc)), 0.0


def diagnose(port: int) -> dict[str, Any]:
    """End-to-end checks for one local SOCKS port (no keys in the result)."""
    import socket

    report: dict[str, Any] = {
        "ok": True,
        "port": port,
        "port_open": False,
        "exit_ip": None,
        "http_ok": False,
        "ipv4_ok": False,
        "ipv6_ok": False,
        "latency_ms": None,
        "error": None,
    }

    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.settimeout(1.5)
            report["port_open"] = sock.connect_ex(("127.0.0.1", port)) == 0
    except OSError:
        report["port_open"] = False

    if not report["port_open"]:
        report["ok"] = False
        report["error"] = "local SOCKS port is closed (Xray is not running)"
        return report

    ok, body, elapsed = _curl_check(port, "https://api.ipify.org?format=json")
    if ok:
        try:
            report["exit_ip"] = json.loads(body).get("ip")
        except json.JSONDecodeError:
            report["exit_ip"] = body[:60]
        report["http_ok"] = True
        report["latency_ms"] = int(elapsed)
    else:
        report["error"] = body

    report["ipv4_ok"], _, _ = _curl_check(port, "https://1.1.1.1/cdn-cgi/trace", timeout=8)
    report["ipv6_ok"], _, _ = _curl_check(port, "https://[2606:4700:4700::1111]/cdn-cgi/trace", timeout=8)
    return report


def test_profiles() -> dict[str, Any]:
    state = read_json(STATE_PATH)
    ports = state.get("ports") or {}
    if not state.get("pids") or not all(env.pid_alive(int(pid)) for pid in state["pids"]):
        return {"ok": False, "error": "Xray is not running: apply a subscription first"}
    if not ports:
        return {"ok": False, "error": "no active nodes"}

    import concurrent.futures

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(probe, port): pid for pid, port in ports.items()}
        for future in concurrent.futures.as_completed(futures):
            pid = futures[future]
            results.append({"id": pid, **future.result()})
    results.sort(key=lambda item: item["id"])
    return {"ok": True, "results": results}


# ------------------------------------------------------------------ commands

def status() -> dict[str, Any]:
    state = read_json(STATE_PATH)
    running = bool(state.get("pids")) and all(env.pid_alive(int(pid)) for pid in state["pids"])
    return {
        "ok": True,
        "running": running,
        "interface": state.get("interface"),
        "profiles": state.get("profiles", []),
        "ports": state.get("ports", {}) if running else {},
    }


def stop() -> dict[str, Any]:
    stop_core(read_json(STATE_PATH))
    write_json(STATE_PATH, {"pids": [], "ports": {}, "profiles": [], "hash": ""}, private=True)
    return {"ok": True}


GITHUB_LATEST = "https://api.github.com/repos/XTLS/Xray-core/releases/latest"


def version_tuple(text: str) -> tuple[int, ...]:
    match = re.search(r"(\d+)\.(\d+)\.(\d+)", text or "")
    return tuple(int(part) for part in match.groups()) if match else (0, 0, 0)


def _github_json(url: str) -> dict[str, Any]:
    curl = env.curl_binary()
    if not curl:
        raise RuntimeError("curl not found")
    result = subprocess.run(
        [curl, "-fsSL", "--max-time", "30", "-A", "tabhaze", url],
        capture_output=True,
        timeout=35,
    )
    if result.returncode != 0:
        raise RuntimeError((result.stderr or b"").decode("utf-8", "replace").strip()[:200])
    return json.loads(result.stdout.decode("utf-8", "replace"))


def xray_check() -> dict[str, Any]:
    current = safe_xray_version()
    try:
        release = _github_json(GITHUB_LATEST)
    except (RuntimeError, json.JSONDecodeError) as exc:
        return {"ok": False, "error": str(exc)[:200], "current": current}

    latest = str(release.get("tag_name") or "").lstrip("v")
    asset_name = env.xray_asset()
    asset = next((item for item in release.get("assets", []) if item.get("name") == asset_name), None)
    if asset is None:
        return {"ok": False, "error": f"release has no {asset_name}", "current": current}

    return {
        "ok": True,
        "current": current,
        "latest": latest,
        "asset": asset_name,
        "url": asset.get("browser_download_url"),
        "digest": asset.get("digest") or "",
        "update_available": version_tuple(latest) > version_tuple(current),
    }


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _expected_digest(info: dict[str, Any]) -> str:
    digest = str(info.get("digest") or "")
    if digest.startswith("sha256:"):
        return digest.split(":", 1)[1].lower()
    # Older releases publish a .dgst file next to the archive.
    curl = env.curl_binary()
    if not curl or not info.get("url"):
        return ""
    try:
        result = subprocess.run(
            [curl, "-fsSL", "--max-time", "20", f"{info['url']}.dgst"],
            capture_output=True,
            timeout=25,
        )
        text = result.stdout.decode("utf-8", "replace")
        match = re.search(r"SHA2-256=\s*([0-9a-fA-F]{64})", text)
        return match.group(1).lower() if match else ""
    except (subprocess.TimeoutExpired, OSError):
        return ""


def xray_update() -> dict[str, Any]:
    info = xray_check()
    if not info.get("ok"):
        return info
    if not info.get("update_available"):
        return {"ok": True, "updated": False, "current": info["current"], "latest": info["latest"]}

    expected = _expected_digest(info)
    if not expected:
        return {"ok": False, "error": "release has no checksum, update refused"}

    state = read_json(STATE_PATH)
    binary = Path(env.xray_binary())
    backup = binary.with_suffix(binary.suffix + ".backup")
    with tempfile.TemporaryDirectory() as tmp_dir:
        archive = Path(tmp_dir) / "xray.zip"
        curl = env.curl_binary()
        if not curl:
            return {"ok": False, "error": "curl not found"}
        result = subprocess.run(
            [curl, "-fsSL", "--max-time", "300", "-o", str(archive), info["url"]],
            capture_output=True,
            timeout=320,
        )
        if result.returncode != 0:
            return {"ok": False, "error": mask_secrets(result.stderr.decode("utf-8", "replace"))}

        actual = _sha256_file(archive)
        if actual != expected:
            return {"ok": False, "error": "checksum mismatch, update refused"}

        stop_core(state)
        try:
            if binary.exists():
                shutil.copy2(binary, backup)
            with zipfile.ZipFile(archive) as bundle:
                member = next(
                    name
                    for name in bundle.namelist()
                    if Path(name).name in {"xray", "xray.exe"}
                )
                binary.write_bytes(bundle.read(member))
            binary.chmod(0o755)
            if state.get("ports"):
                process = subprocess.Popen(
                    [str(binary), "run", "-c", str(CONFIG_PATH)],
                    stdin=subprocess.DEVNULL,
                    stdout=open(LOG_PATH, "a", encoding="utf-8"),
                    stderr=subprocess.STDOUT,
                    close_fds=True,
                    **env.popen_kwargs(),
                )
                wait_ready(list(state["ports"].values()), process)
                state["pids"] = [process.pid]
                write_json(STATE_PATH, state, private=True)
        except Exception as exc:  # noqa: BLE001 - rollback path
            if backup.exists():
                os.replace(backup, binary)
                binary.chmod(0o755)
                try:
                    process = subprocess.Popen(
                        [str(binary), "run", "-c", str(CONFIG_PATH)],
                        stdin=subprocess.DEVNULL,
                        stdout=open(LOG_PATH, "a", encoding="utf-8"),
                        stderr=subprocess.STDOUT,
                        close_fds=True,
                        **env.popen_kwargs(),
                    )
                    wait_ready(list(state.get("ports", {}).values()) or [1], process)
                    state["pids"] = [process.pid]
                    write_json(STATE_PATH, state, private=True)
                except Exception:  # noqa: BLE001
                    pass
            return {"ok": False, "error": f"update failed: {exc}"}

    return {
        "ok": True,
        "updated": True,
        "current": info["current"],
        "latest": info["latest"],
    }


def autostart_path() -> Path:
    if env.IS_WINDOWS:
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
        return base / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / "tabhaze.cmd"
    if env.IS_MACOS:
        return Path.home() / "Library" / "LaunchAgents" / "com.tabhaze.autostart.plist"
    return Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "autostart" / "tabhaze.desktop"


def autostart_command() -> str:
    host_script = Path(__file__).resolve()
    if env.IS_WINDOWS:
        return f'"{sys.executable}" "{host_script}" --autostart'
    return f'"{sys.executable}" "{host_script}" --autostart'


def autostart_status() -> dict[str, Any]:
    path = autostart_path()
    return {"ok": True, "enabled": path.exists(), "path": str(path)}


def set_autostart(enabled: bool) -> dict[str, Any]:
    path = autostart_path()
    if not enabled:
        try:
            path.unlink()
        except FileNotFoundError:
            pass
        if env.IS_MACOS:
            subprocess.run(["launchctl", "unload", str(path)], capture_output=True)
        log("autostart disabled")
        return {"ok": True, "enabled": False}

    path.parent.mkdir(parents=True, exist_ok=True)
    if env.IS_WINDOWS:
        path.write_text(f"@echo off\r\n{autostart_command()}\r\n", encoding="ascii")
    elif env.IS_MACOS:
        path.write_text(
            """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.tabhaze.autostart</string>
  <key>ProgramArguments</key>
  <array>
    <string>%s</string>
    <string>%s</string>
    <string>--autostart</string>
  </array>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
""" % (sys.executable, Path(__file__).resolve()),
            encoding="utf-8",
        )
        subprocess.run(["launchctl", "load", str(path)], capture_output=True)
    else:
        path.write_text(
            """[Desktop Entry]
Type=Application
Name=Tabhaze
Comment=Start the Tabhaze Xray core with the last applied profile
Exec=%s
Terminal=false
NoDisplay=true
X-GNOME-Autostart-enabled=true
""" % autostart_command(),
            encoding="utf-8",
        )
    log(f"autostart enabled: {path}")
    return {"ok": True, "enabled": True, "path": str(path)}


def run_autostart() -> int:
    """Start Xray with the saved config, if any. Used at login."""
    state = read_json(STATE_PATH)
    config_path = CONFIG_PATH
    if not config_path.exists() or not state.get("ports"):
        log("autostart: no saved config, nothing to do")
        return 0
    if state.get("pids") and all(env.pid_alive(int(pid)) for pid in state["pids"]):
        log("autostart: Xray already running")
        return 0
    binary = env.xray_binary()
    process = subprocess.Popen(
        [binary, "run", "-c", str(config_path)],
        stdin=subprocess.DEVNULL,
        stdout=open(LOG_PATH, "a", encoding="utf-8"),
        stderr=subprocess.STDOUT,
        close_fds=True,
        **env.popen_kwargs(),
    )
    try:
        wait_ready(list(state["ports"].values()), process)
    except RuntimeError as exc:
        log(f"autostart failed: {exc}")
        return 1
    state["pids"] = [process.pid]
    write_json(STATE_PATH, state, private=True)
    log("autostart: Xray started")
    return 0


def safe_xray_version() -> str:
    try:
        out = subprocess.run(
            [env.xray_binary(), "version"], capture_output=True, timeout=5, text=True
        )
        return (out.stdout or out.stderr).splitlines()[0] if out.returncode == 0 else "unknown"
    except Exception:  # noqa: BLE001
        return "unknown"


def handle(message: dict[str, Any]) -> dict[str, Any]:
    cmd = message.get("cmd")
    if cmd == "apply":
        return apply_profiles(list(message.get("profiles") or []))
    if cmd == "stop":
        return stop()
    if cmd == "status":
        return status()
    if cmd == "test":
        return test_profiles()
    if cmd == "autostartStatus":
        return autostart_status()
    if cmd == "setAutostart":
        return set_autostart(bool(message.get("enabled")))
    if cmd == "xrayCheck":
        return xray_check()
    if cmd == "xrayUpdate":
        return xray_update()
    if cmd == "addKeys":
        return add_keys(str(message.get("text") or ""))
    if cmd == "importJson":
        return import_json_config(str(message.get("raw") or ""), str(message.get("name") or ""))
    if cmd == "diagnose":
        return diagnose(int(message.get("port") or 0))
    if cmd == "profiles":
        return fetch_profiles(str(message.get("url") or ""))
    if cmd == "fetch_sub":
        return fetch_subscription(str(message.get("url") or ""))
    if cmd == "ping":
        return {"ok": True, "version": 1, "xray": safe_xray_version(), "platform": sys.platform}
    return {"ok": False, "error": f"unknown command: {cmd}"}


# ------------------------------------------------------------------- framing

def read_message() -> dict[str, Any] | None:
    header = sys.stdin.buffer.read(4)
    if len(header) < 4:
        return None
    (length,) = struct.unpack("<I", header)
    if length == 0 or length > 64 * 1024 * 1024:
        return None
    payload = sys.stdin.buffer.read(length)
    return json.loads(payload.decode("utf-8"))


def send_message(payload: dict[str, Any]) -> None:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("<I", len(body)))
    sys.stdout.buffer.write(body)
    sys.stdout.buffer.flush()


def main() -> int:
    log(f"host started on {sys.platform}")
    while True:
        try:
            message = read_message()
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            log(f"bad message: {exc}")
            continue
        if message is None:
            log("stdin closed, exiting (Xray stays detached)")
            return 0
        try:
            response = handle(message)
        except Exception as exc:  # noqa: BLE001 - keep the host alive
            log(f"command failed: {exc}")
            response = {"ok": False, "error": str(exc)}
        try:
            send_message(response)
        except OSError:
            return 0


def selftest() -> dict[str, Any]:
    try:
        binary = env.xray_binary()
    except RuntimeError as exc:
        return {"ok": False, "error": str(exc)}
    return {
        "ok": True,
        "xray": safe_xray_version(),
        "binary": binary,
        "state_dir": str(STATE_DIR),
    }


if __name__ == "__main__":
    if "--autostart" in sys.argv:
        raise SystemExit(run_autostart())
    if "--selftest" in sys.argv:
        print(json.dumps(selftest(), ensure_ascii=False))
        raise SystemExit(0)
    if "--autostart-enable" in sys.argv:
        print(json.dumps(set_autostart(True), ensure_ascii=False))
        raise SystemExit(0)
    if "--stop" in sys.argv:
        print(json.dumps(stop(), ensure_ascii=False))
        raise SystemExit(0)
    if "--autostart-disable" in sys.argv:
        print(json.dumps(set_autostart(False), ensure_ascii=False))
        raise SystemExit(0)
    raise SystemExit(main())
