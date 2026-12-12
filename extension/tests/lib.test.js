const test = require("node:test");
const assert = require("node:assert/strict");
const {
  countryCodeFromName,
  badgeLabel,
  proxyForTab,
  decodeSubscription,
  nameFromLink
} = require("../lib.js");

test("country code from flag emoji", () => {
  assert.equal(countryCodeFromName("🇩🇪 Германия"), "DE");
  assert.equal(countryCodeFromName("🇷🇺Россия * (YouTube 4K)"), "RU");
  assert.equal(countryCodeFromName("BAL_FL2_fl09"), "");
});

test("badge label", () => {
  assert.equal(badgeLabel("🇩🇪 Германия"), "DE");
  assert.equal(badgeLabel("BAL_FL2_fl09"), "BA");
});

test("proxyForTab returns SOCKS for assigned tab only", () => {
  const tabProfiles = new Map([[7, "de"]]);
  const ports = { de: 21001 };

  assert.deepEqual(proxyForTab(tabProfiles, ports, 7), {
    type: "socks",
    host: "127.0.0.1",
    port: 21001,
    proxyDNS: true,
    username: "",
    password: ""
  });
  assert.equal(proxyForTab(tabProfiles, ports, 8), null);
  assert.equal(proxyForTab(tabProfiles, ports, -1), null);
  assert.equal(proxyForTab(new Map([[9, "de"]]), {}, 9), null);
});

test("decodeSubscription handles base64 blobs and plain lists", () => {
  const plain = "vless://a@b:1#🇩🇪%20DE\nss://x@y:2#LT\n";
  assert.equal(decodeSubscription(plain).length, 2);

  const encoded = Buffer.from(plain, "utf8").toString("base64");
  assert.deepEqual(decodeSubscription(encoded), decodeSubscription(plain));
  assert.deepEqual(decodeSubscription(""), []);
});

test("nameFromLink decodes the fragment", () => {
  assert.equal(nameFromLink("vless://a@b:1#%F0%9F%87%A9%F0%9F%87%AA%20Germany", 1), "🇩🇪 Germany");
  assert.equal(nameFromLink("vless://a@b:1", 3), "Сервер 3");
});
