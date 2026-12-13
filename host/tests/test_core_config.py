import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import core  # noqa: E402


def profile(identifier):
    return {
        "id": identifier,
        "outbound": {
            "protocol": "vless",
            "settings": {"vnext": []},
            "streamSettings": {"network": "tcp", "security": "none"},
        },
    }


class BuildConfigTest(unittest.TestCase):
    def test_interface_and_fast_connect(self):
        config = core.build_config([profile("de")], [21000], interface="wlan0")
        outbound = config["outbounds"][0]
        sockopt = outbound["streamSettings"]["sockopt"]
        self.assertEqual(sockopt["interface"], "wlan0")
        self.assertEqual(sockopt["domainStrategy"], "UseIP")
        self.assertIn("happyEyeballs", sockopt)

    def test_without_interface(self):
        config = core.build_config([profile("de")], [21000])
        sockopt = config["outbounds"][0]["streamSettings"]["sockopt"]
        self.assertNotIn("interface", sockopt)

    def test_routing_rule_matches_inbound(self):
        config = core.build_config([profile("a"), profile("b")], [21001, 21002])
        rules = config["routing"]["rules"]
        self.assertEqual(rules[0]["inboundTag"], ["in-a"])
        self.assertEqual(rules[0]["outboundTag"], "out-a")
        self.assertEqual(rules[1]["outboundTag"], "out-b")


if __name__ == "__main__":
    unittest.main()
