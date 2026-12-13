import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import tabhaze_host  # noqa: E402


def config(**outbound):
    base = {"protocol": "vless", "settings": {"vnext": []}, "streamSettings": {"network": "tcp"}}
    base.update(outbound)
    return base


class ImportJsonTest(unittest.TestCase):
    def test_valid_config_extracts_outbound(self):
        raw = json.dumps({"outbounds": [config(tag="My DE"), {"protocol": "freedom"}]})
        result = tabhaze_host.import_json_config(raw)
        self.assertTrue(result["ok"])
        self.assertEqual(len(result["profiles"]), 1)
        self.assertEqual(result["profiles"][0]["name"], "My DE")
        self.assertNotIn("tag", result["profiles"][0]["outbound"])
        self.assertTrue(result["warnings"])

    def test_custom_name_wins(self):
        raw = json.dumps({"outbounds": [config(tag="ignored")]})
        result = tabhaze_host.import_json_config(raw, "Custom")
        self.assertEqual(result["profiles"][0]["name"], "Custom")

    def test_unknown_field_rejected(self):
        raw = json.dumps({"outbounds": [config(evil="rm -rf")]})
        result = tabhaze_host.import_json_config(raw)
        self.assertFalse(result["ok"])
        self.assertIn("evil", result["error"])

    def test_invalid_json_reports_position(self):
        result = tabhaze_host.import_json_config("{not json")
        self.assertFalse(result["ok"])
        self.assertIn("invalid JSON", result["error"])

    def test_list_form(self):
        result = tabhaze_host.import_json_config(json.dumps([config()]))
        self.assertTrue(result["ok"])

    def test_no_supported_outbounds(self):
        result = tabhaze_host.import_json_config(json.dumps({"outbounds": [{"protocol": "freedom"}]}))
        self.assertFalse(result["ok"])


if __name__ == "__main__":
    unittest.main()
