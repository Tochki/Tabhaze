import base64
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import core  # noqa: E402
import links  # noqa: E402


VLESS_REALITY = (
    "vless://11111111-2222-3333-4444-555555555555@example.org:443"
    "?encryption=none&type=tcp&security=reality&sni=example.org&fp=chrome"
    "&pbk=PUBLICKEY_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA&sid=0123456789abcdef"
    "#%F0%9F%87%A9%F0%9F%87%AA%20Germany"
)

VLESS_GRPC = (
    "vless://11111111-2222-3333-4444-555555555555@grpc.example.org:443"
    "?encryption=none&type=grpc&serviceName=my-grpc&mode=gun&security=reality"
    "&sni=grpc.example.org&fp=chrome&pbk=PUBLICKEY&sid=aa"
)

VLESS_XHTTP = (
    "vless://11111111-2222-3333-4444-555555555555@xhttp.example.org:443"
    "?encryption=none&type=xhttp&path=%2Fvpn&mode=auto&security=tls"
    "&sni=xhttp.example.org&fp=firefox&alpn=h2"
)

VLESS_WS = (
    "vless://11111111-2222-3333-4444-555555555555@ws.example.org:443"
    "?encryption=none&type=ws&path=%2Fstream&host=cdn.example.org&security=tls"
    "&sni=cdn.example.org&fp=firefox&alpn=http%2F1.1"
)

SS_LINK = (
    "ss://"
    + base64.b64encode(b"chacha20-ietf-poly1305:secret-pass").decode()
    + "@ss.example.org:1234#SS%20node"
)

VMESS_LINK = (
    "vmess://"
    + base64.b64encode(
        json.dumps(
            {
                "v": "2",
                "ps": "vmess node",
                "add": "vmess.example.org",
                "port": "443",
                "id": "11111111-2222-3333-4444-555555555555",
                "net": "ws",
                "path": "/ws",
                "host": "vmess.example.org",
                "tls": "tls",
                "sni": "vmess.example.org",
            }
        ).encode()
    ).decode()
)


class ParseVlessTest(unittest.TestCase):
    def test_reality_tcp(self):
        profile = links.parse_link(VLESS_REALITY)
        self.assertEqual(profile["name"], "🇩🇪 Germany")
        outbound = profile["outbound"]
        self.assertEqual(outbound["protocol"], "vless")
        user = outbound["settings"]["vnext"][0]["users"][0]
        self.assertEqual(user["id"], "11111111-2222-3333-4444-555555555555")
        stream = outbound["streamSettings"]
        self.assertEqual(stream["network"], "tcp")
        self.assertEqual(stream["security"], "reality")
        self.assertEqual(stream["realitySettings"]["serverName"], "example.org")
        self.assertEqual(stream["realitySettings"]["publicKey"], "PUBLICKEY_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
        self.assertEqual(stream["realitySettings"]["fingerprint"], "chrome")

    def test_grpc_reality(self):
        stream = links.parse_link(VLESS_GRPC)["outbound"]["streamSettings"]
        self.assertEqual(stream["network"], "grpc")
        self.assertEqual(stream["grpcSettings"]["serviceName"], "my-grpc")
        self.assertTrue(stream["grpcSettings"]["multiMode"])

    def test_xhttp_tls(self):
        stream = links.parse_link(VLESS_XHTTP)["outbound"]["streamSettings"]
        self.assertEqual(stream["network"], "xhttp")
        self.assertEqual(stream["xhttpSettings"]["path"], "/vpn")
        self.assertEqual(stream["xhttpSettings"]["mode"], "auto")
        self.assertEqual(stream["tlsSettings"]["alpn"], ["h2"])

    def test_ws_tls(self):
        stream = links.parse_link(VLESS_WS)["outbound"]["streamSettings"]
        self.assertEqual(stream["network"], "ws")
        self.assertEqual(stream["wsSettings"]["path"], "/stream")
        self.assertEqual(stream["wsSettings"]["headers"]["Host"], "cdn.example.org")


class ParseOtherTest(unittest.TestCase):
    def test_shadowsocks(self):
        outbound = links.parse_link(SS_LINK)["outbound"]
        server = outbound["settings"]["servers"][0]
        self.assertEqual(outbound["protocol"], "shadowsocks")
        self.assertEqual(server["address"], "ss.example.org")
        self.assertEqual(server["port"], 1234)
        self.assertEqual(server["method"], "chacha20-ietf-poly1305")
        self.assertEqual(server["password"], "secret-pass")

    def test_vmess(self):
        outbound = links.parse_link(VMESS_LINK)["outbound"]
        self.assertEqual(outbound["protocol"], "vmess")
        self.assertEqual(outbound["streamSettings"]["network"], "ws")
        self.assertEqual(outbound["streamSettings"]["security"], "tls")

    def test_unknown_scheme(self):
        with self.assertRaises(links.LinkError):
            links.parse_link("hysteria2://example.org:443#x")


class SubscriptionTest(unittest.TestCase):
    def test_base64_subscription(self):
        body = base64.b64encode(
            f"{VLESS_REALITY}\n{SS_LINK}\n".encode()
        ).decode()
        profiles = links.parse_subscription(body)
        self.assertEqual(len(profiles), 2)
        self.assertEqual(profiles[1]["name"], "SS node")

    def test_plain_subscription_skips_broken_lines(self):
        body = f"{VLESS_WS}\nhttps://not-a-key\n{SS_LINK}\n"
        profiles = links.parse_subscription(body)
        self.assertEqual(len(profiles), 2)


class ConfigTest(unittest.TestCase):
    def test_build_config(self):
        parsed = [
            {"id": "a", "name": "A", "outbound": links.parse_link(VLESS_REALITY)["outbound"]},
            {"id": "b", "name": "B", "outbound": links.parse_link(SS_LINK)["outbound"]},
        ]
        config = core.build_config(parsed, [21001, 21002])
        self.assertEqual([i["port"] for i in config["inbounds"]], [21001, 21002])
        self.assertEqual(config["inbounds"][0]["tag"], "in-a")
        self.assertEqual(config["outbounds"][0]["tag"], "out-a")
        self.assertEqual(config["routing"]["rules"][1]["inboundTag"], ["in-b"])
        self.assertEqual(config["routing"]["rules"][1]["outboundTag"], "out-b")
        self.assertEqual(config["outbounds"][-1]["protocol"], "blackhole")

    def test_allocate_ports_unique(self):
        ports = core.allocate_ports(5, start=23100)
        self.assertEqual(len(set(ports)), 5)
        self.assertTrue(all(port >= 23100 for port in ports))


if __name__ == "__main__":
    unittest.main()
