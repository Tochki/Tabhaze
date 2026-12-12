import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402

VLESS_LINK = (
    "vless://11111111-2222-3333-4444-555555555555@example.org:443"
    "?encryption=none&type=tcp&security=reality&sni=example.org&fp=chrome"
    "&pbk=KEY&sid=aa#Node"
)


def xray_config(remarks="🇩🇪 DE", network="xhttp"):
    return {
        "remarks": remarks,
        "outbounds": [
            {
                "tag": "proxy",
                "protocol": "vless",
                "settings": {"vnext": [{"address": "de.example.org", "port": 443, "users": [{"id": "u"}]}]},
                "streamSettings": {"network": network, "security": "tls"},
            },
            {"tag": "direct", "protocol": "freedom"},
        ],
    }


class PayloadTest(unittest.TestCase):
    def test_full_json_configs_preferred(self):
        body = json.dumps([xray_config(), xray_config("🇫🇮 FI")])
        profiles = tabhaze_host.parse_payload(body)
        self.assertEqual(len(profiles), 2)
        self.assertEqual(profiles[0]["name"], "🇩🇪 DE")
        self.assertEqual(profiles[0]["outbound"]["protocol"], "vless")
        self.assertEqual(profiles[0]["outbound"]["streamSettings"]["network"], "xhttp")
        self.assertNotIn("tag", profiles[0]["outbound"])
        self.assertEqual(len(profiles[0]["key"]), 12)

    def test_json_without_proxy_outbound_is_skipped(self):
        body = json.dumps([{"remarks": "x", "outbounds": [{"tag": "direct", "protocol": "freedom"}]}])
        self.assertEqual(tabhaze_host.parse_payload(body), [])

    def test_falls_back_to_links(self):
        profiles = tabhaze_host.parse_payload(VLESS_LINK)
        self.assertEqual(len(profiles), 1)
        self.assertEqual(profiles[0]["name"], "Node")
        self.assertEqual(profiles[0]["outbound"]["protocol"], "vless")

    def test_broken_body_returns_empty(self):
        self.assertEqual(tabhaze_host.parse_payload("not a subscription"), [])


if __name__ == "__main__":
    unittest.main()
