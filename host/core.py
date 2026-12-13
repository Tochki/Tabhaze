"""Build a single Xray-core config with one SOCKS inbound per VPN profile.

Every profile (one share link) gets its own localhost SOCKS port, and a routing
rule pins that inbound to the matching outbound. The Firefox extension then
assigns ports to tabs; Xray itself knows nothing about tabs.
"""

from __future__ import annotations

import copy
import socket
from typing import Any

PORT_RANGE = range(21000, 22000)


def allocate_ports(count: int, start: int = 21000) -> list[int]:
    """Return `count` ports that are currently free on 127.0.0.1."""
    ports: list[int] = []
    for port in range(start, start + 2000):
        if len(ports) == count:
            break
        if port in ports:
            continue
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("127.0.0.1", port))
            except OSError:
                continue
        ports.append(port)
    if len(ports) < count:
        raise RuntimeError("no free local ports for Xray inbounds")
    return ports


def build_config(
    profiles: list[dict[str, Any]],
    ports: list[int],
    interface: str | None = None,
) -> dict[str, Any]:
    if len(profiles) != len(ports):
        raise ValueError("profiles and ports length mismatch")

    inbounds = []
    outbounds = []
    rules = []
    for profile, port in zip(profiles, ports):
        inbound_tag = f"in-{profile['id']}"
        outbound_tag = f"out-{profile['id']}"

        inbounds.append(
            {
                "tag": inbound_tag,
                "listen": "127.0.0.1",
                "port": port,
                "protocol": "socks",
                "settings": {"auth": "noauth"},
                "sniffing": {"enabled": False},
            }
        )

        outbound = copy.deepcopy(profile["outbound"])
        outbound["tag"] = outbound_tag
        stream = outbound.setdefault("streamSettings", {})
        sockopt = stream.setdefault("sockopt", {})
        if interface:
            # Pin the tunnel to the real uplink so a system-wide VPN (Happ,
            # WireGuard, ...) cannot capture and break our connections.
            sockopt["interface"] = interface
        # Race IPv4/IPv6 instead of waiting for a broken family to time out;
        # shaves hundreds of ms on networks with unusable IPv6.
        sockopt.setdefault("domainStrategy", "UseIP")
        sockopt.setdefault("happyEyeballs", {"tryDelayMs": 200, "maxConcurrentTry": 4})
        outbounds.append(outbound)

        rules.append(
            {
                "type": "field",
                "inboundTag": [inbound_tag],
                "outboundTag": outbound_tag,
            }
        )

    outbounds.append({"tag": "direct", "protocol": "freedom"})
    outbounds.append({"tag": "block", "protocol": "blackhole"})

    return {
        "log": {"loglevel": "warning", "access": "none"},
        "inbounds": inbounds,
        "outbounds": outbounds,
        "routing": {
            "domainStrategy": "AsIs",
            "rules": rules,
        },
    }
