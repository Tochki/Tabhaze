"""Parse VPN share links (vless://, vmess://, trojan://, ss://) into Xray outbounds.

Only the pieces that are needed to build an Xray-core configuration are
implemented. Everything runs locally: links never leave the machine.
"""

from __future__ import annotations

import base64
import binascii
import json
import urllib.parse
from typing import Any

# Xray transport names -> share-link "type" values we understand.
SUPPORTED_VLESS_NETWORKS = {"tcp", "ws", "grpc", "xhttp", "httpupgrade", "quic", "kcp"}
SUPPORTED_SECURITY = {"none", "tls", "reality"}


class LinkError(ValueError):
    """Raised when a share link cannot be parsed."""


def _b64decode_padded(value: str) -> bytes:
    value = value.strip().replace("-", "+").replace("_", "/")
    value += "=" * (-len(value) % 4)
    return base64.b64decode(value, validate=False)


def _decode_name(fragment: str, fallback: str) -> str:
    name = urllib.parse.unquote(fragment or "").strip()
    return name or fallback


def _split_alpn(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


def _tls_stream_settings(host: str, query: dict[str, str]) -> dict[str, Any]:
    security = (query.get("security") or "none").lower()
    sni = query.get("sni") or query.get("host") or host
    fingerprint = query.get("fp") or None

    settings: dict[str, Any] = {}
    if security == "reality":
        public_key = query.get("pbk")
        if not public_key:
            raise LinkError("reality link without pbk (public key)")
        settings["security"] = "reality"
        settings["realitySettings"] = {
            "serverName": sni,
            "fingerprint": fingerprint or "chrome",
            "publicKey": public_key,
            "shortId": query.get("sid", ""),
            "spiderX": query.get("spx", ""),
        }
    elif security == "tls":
        tls: dict[str, Any] = {"serverName": sni, "allowInsecure": False}
        alpn = _split_alpn(query.get("alpn"))
        if alpn:
            tls["alpn"] = alpn
        if fingerprint:
            tls["fingerprint"] = fingerprint
        settings["security"] = "tls"
        settings["tlsSettings"] = tls
    else:
        settings["security"] = "none"
    return settings


def _transport_settings(host: str, query: dict[str, str]) -> dict[str, Any]:
    network = (query.get("type") or "tcp").lower()
    if network not in SUPPORTED_VLESS_NETWORKS:
        raise LinkError(f"unsupported transport: {network}")

    path = urllib.parse.unquote(query.get("path") or "")
    header_host = query.get("host") or query.get("sni") or host

    settings: dict[str, Any] = {"network": network}
    if network == "ws":
        settings["wsSettings"] = {
            "path": path or "/",
            "headers": {"Host": header_host},
        }
    elif network == "grpc":
        settings["grpcSettings"] = {
            "serviceName": query.get("serviceName") or "",
            "multiMode": (query.get("mode") or "").lower() in {"gun", "multi"},
        }
    elif network == "xhttp":
        xhttp: dict[str, Any] = {"path": path or "/"}
        if header_host:
            xhttp["host"] = header_host
        mode = (query.get("mode") or "").lower()
        if mode in {"auto", "packet-up", "stream-up", "stream-one"}:
            xhttp["mode"] = mode
        settings["xhttpSettings"] = xhttp
    elif network == "httpupgrade":
        settings["httpupgradeSettings"] = {
            "path": path or "/",
            "host": header_host,
        }
    elif network == "tcp":
        header_type = (query.get("headerType") or "none").lower()
        if header_type not in {"none", ""}:
            settings["tcpSettings"] = {
                "header": {
                    "type": "http",
                    "request": {
                        "path": [path or "/"],
                        "headers": {"Host": [header_host]},
                    },
                }
            }
    return settings


def _parse_vless(link: str) -> dict[str, Any]:
    parts = urllib.parse.urlsplit(link)
    uuid = urllib.parse.unquote(parts.username or "")
    host = parts.hostname
    port = parts.port
    if not uuid or not host or not port:
        raise LinkError("vless link is missing uuid/host/port")
    query = dict(urllib.parse.parse_qsl(parts.query, keep_blank_values=True))

    user: dict[str, Any] = {
        "id": uuid,
        "encryption": query.get("encryption") or "none",
    }
    if query.get("flow"):
        user["flow"] = query["flow"]

    stream = _tls_stream_settings(host, query)
    stream.update(_transport_settings(host, query))

    return {
        "protocol": "vless",
        "settings": {
            "vnext": [
                {
                    "address": host,
                    "port": port,
                    "users": [user],
                }
            ]
        },
        "streamSettings": stream,
    }


def _parse_vmess(link: str) -> dict[str, Any]:
    raw = link[len("vmess://") :].split("#", 1)[0].strip()
    try:
        data = json.loads(_b64decode_padded(raw).decode("utf-8"))
    except (binascii.Error, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise LinkError(f"bad vmess payload: {exc}") from exc

    host = str(data.get("add") or "")
    port = int(data.get("port") or 0)
    uuid = str(data.get("id") or "")
    if not host or not port or not uuid:
        raise LinkError("vmess link is missing add/port/id")

    network = str(data.get("net") or "tcp").lower()
    host_header = str(data.get("host") or "") or str(data.get("sni") or host)
    path = str(data.get("path") or "/")
    tls_enabled = str(data.get("tls") or "").lower() in {"tls", "reality"}

    stream: dict[str, Any] = {"network": network}
    if tls_enabled:
        tls_settings: dict[str, Any] = {
            "serverName": str(data.get("sni") or host_header),
            "allowInsecure": False,
        }
        alpn = _split_alpn(data.get("alpn"))
        if alpn:
            tls_settings["alpn"] = alpn
        if data.get("fp"):
            tls_settings["fingerprint"] = data["fp"]
        stream["security"] = "tls"
        stream["tlsSettings"] = tls_settings

    if network == "ws":
        stream["wsSettings"] = {"path": path, "headers": {"Host": host_header}}
    elif network == "grpc":
        stream["grpcSettings"] = {
            "serviceName": path.lstrip("/"),
            "multiMode": False,
        }
    elif network == "xhttp":
        stream["xhttpSettings"] = {"path": path, "host": host_header, "mode": "auto"}

    return {
        "protocol": "vmess",
        "settings": {
            "vnext": [
                {
                    "address": host,
                    "port": port,
                    "users": [{"id": uuid, "security": str(data.get("scy") or "auto")}],
                }
            ]
        },
        "streamSettings": stream,
    }


def _parse_trojan(link: str) -> dict[str, Any]:
    parts = urllib.parse.urlsplit(link)
    password = urllib.parse.unquote(parts.username or "")
    host = parts.hostname
    port = parts.port
    if not password or not host or not port:
        raise LinkError("trojan link is missing password/host/port")
    query = dict(urllib.parse.parse_qsl(parts.query, keep_blank_values=True))

    stream = _tls_stream_settings(host, {**query, "security": "tls"})
    stream.update(_transport_settings(host, query))

    return {
        "protocol": "trojan",
        "settings": {"servers": [{"address": host, "port": port, "password": password}]},
        "streamSettings": stream,
    }


def _parse_ss(link: str) -> dict[str, Any]:
    body = link[len("ss://") :]
    fragment = ""
    if "#" in body:
        body, fragment = body.split("#", 1)
    body = body.split("?", 1)[0]  # plugins are not supported
    query = urllib.parse.parse_qs(urllib.parse.urlsplit(link).query)
    if "plugin" in query:
        raise LinkError("shadowsocks plugins (plugin=...) are not supported")

    method = password = host = None
    port = None
    if "@" in body:
        userinfo_b64, hostport = body.rsplit("@", 1)
        try:
            userinfo = _b64decode_padded(userinfo_b64).decode("utf-8")
            method, password = userinfo.split(":", 1)
        except (binascii.Error, UnicodeDecodeError, ValueError):
            method, password = urllib.parse.unquote(userinfo_b64).split(":", 1)
        parsed = urllib.parse.urlsplit(f"//{hostport}")
        host, port = parsed.hostname, parsed.port
    else:
        decoded = _b64decode_padded(body).decode("utf-8")
        userinfo, hostport = decoded.rsplit("@", 1)
        method, password = userinfo.split(":", 1)
        host, port = hostport.rsplit(":", 1)
        port = int(port)

    if not method or password is None or not host or not port:
        raise LinkError("bad shadowsocks link")

    return {
        "protocol": "shadowsocks",
        "settings": {
            "servers": [
                {"address": host, "port": int(port), "method": method, "password": password}
            ]
        },
    }


PARSERS = {
    "vless": _parse_vless,
    "vmess": _parse_vmess,
    "trojan": _parse_trojan,
    "ss": _parse_ss,
}


def parse_link(link: str, fallback_name: str = "Server") -> dict[str, Any]:
    """Return {"name", "link", "outbound"} for a single share link."""
    link = link.strip()
    if "://" not in link:
        raise LinkError("not a share link")
    scheme = link.split("://", 1)[0].lower()
    parser = PARSERS.get(scheme)
    if parser is None:
        raise LinkError(f"unsupported scheme: {scheme}")

    fragment = link.split("#", 1)[1] if "#" in link else ""
    name = _decode_name(fragment, fallback_name)
    outbound = parser(link)
    outbound["tag"] = "proxy-out"
    return {"name": name, "link": link, "outbound": outbound}


def parse_subscription(text: str) -> list[dict[str, Any]]:
    """Parse a subscription body: plain link list or a base64 blob of links."""
    text = text.strip()
    if not text:
        return []

    candidates = [text]
    if "://" not in text:
        try:
            candidates.append(_b64decode_padded(text).decode("utf-8"))
        except (binascii.Error, UnicodeDecodeError):
            pass

    for candidate in candidates:
        lines = [line.strip() for line in candidate.splitlines() if line.strip()]
        if lines and all("://" in line for line in lines):
            return _parse_lines(lines)
    raise LinkError("subscription body does not look like a link list")


def _parse_lines(lines: list[str]) -> list[dict[str, Any]]:
    profiles = []
    for index, link in enumerate(lines, start=1):
        if link.startswith("//") or link.startswith("#"):
            continue
        try:
            profiles.append(parse_link(link, fallback_name=f"Server {index}"))
        except LinkError:
            continue  # a single broken key must not kill the whole subscription
    return profiles
