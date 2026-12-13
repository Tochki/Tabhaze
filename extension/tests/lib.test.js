const test = require("node:test");
const assert = require("node:assert/strict");
const {
  countryCodeFromName,
  badgeLabel,
  proxyForTab,
  proxyForProfile,
  blockedProxyInfo,
  fastestProfileId,
  refreshMinutes,
  hostFromUrl,
  hostMatchesRule,
  containerAssignment,
  displayName,
  isDisabled,
  isFavorite,
  chooseFastest,
  historyStats,
  sha256Hex,
  shouldNotify,
  isPrivateHost,
  ipInCidr,
  isBypassedHost,
  mergeSourceProfiles,
  matchDomainRule,
  THEME_ACCENTS,
  themeAccentColor,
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

test("proxyForProfile builds a SOCKS proxy", () => {
  assert.deepEqual(proxyForProfile({ de: 21001 }, "de"), {
    type: "socks",
    host: "127.0.0.1",
    port: 21001,
    proxyDNS: true,
    username: "",
    password: ""
  });
  assert.equal(proxyForProfile({}, "de"), null);
  assert.equal(proxyForProfile({ de: 21001 }, "auto"), null);
});

test("isPrivateHost detects LAN, localhost and private ranges", () => {
  assert.equal(isPrivateHost("localhost"), true);
  assert.equal(isPrivateHost("router.local"), true);
  assert.equal(isPrivateHost("127.0.0.1"), true);
  assert.equal(isPrivateHost("192.168.1.1"), true);
  assert.equal(isPrivateHost("10.0.0.5"), true);
  assert.equal(isPrivateHost("172.20.1.1"), true);
  assert.equal(isPrivateHost("172.32.1.1"), false);
  assert.equal(isPrivateHost("example.com"), false);
  assert.equal(isPrivateHost("[::1]"), true);
});

test("ipInCidr matches IPv4 ranges", () => {
  assert.equal(ipInCidr("192.168.1.5", "192.168.1.0/24"), true);
  assert.equal(ipInCidr("192.168.2.5", "192.168.1.0/24"), false);
  assert.equal(ipInCidr("10.1.2.3", "10.0.0.0/8"), true);
  assert.equal(ipInCidr("8.8.8.8", "0.0.0.0/0"), true);
  assert.equal(ipInCidr("1.2.3.4", "1.2.3.4"), true);
  assert.equal(ipInCidr("not-an-ip", "1.2.3.4/32"), false);
});

test("isBypassedHost covers private hosts and custom CIDRs", () => {
  assert.equal(isBypassedHost("192.168.0.1", []), true);
  assert.equal(isBypassedHost("example.com", []), false);
  assert.equal(isBypassedHost("203.0.113.5", ["203.0.113.0/24"]), true);
  assert.equal(isBypassedHost("203.0.114.5", ["203.0.113.0/24"]), false);
});

test("mergeSourceProfiles keeps the highest-priority source", () => {
  const sources = [
    { id: "a", priority: 2, name: "Backup" },
    { id: "b", priority: 1, name: "Main" }
  ];
  const collected = {
    a: [{ id: "x", name: "X from backup" }],
    b: [{ id: "x", name: "X from main" }, { id: "y", name: "Y" }]
  };
  const merged = mergeSourceProfiles(sources, collected);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((profile) => profile.id === "x").name, "X from main");
  assert.equal(merged.find((profile) => profile.id === "x").sourceId, "b");
});

test("sha256Hex is stable and 64 chars", async () => {
  const digest = await sha256Hex("tabhaze");
  assert.equal(digest.length, 64);
  assert.equal(digest, await sha256Hex("tabhaze"));
  assert.notEqual(digest, await sha256Hex("tabhaze2"));
});

test("shouldNotify respects the cooldown", () => {
  assert.equal(shouldNotify(0, 1000, 500), true);
  assert.equal(shouldNotify(900, 1000, 500), false);
  assert.equal(shouldNotify(400, 1000, 500), true);
});

test("themeAccentColor falls back to blue", () => {
  assert.equal(themeAccentColor("green"), THEME_ACCENTS.green);
  assert.equal(themeAccentColor("unknown"), THEME_ACCENTS.blue);
  assert.equal(themeAccentColor(undefined), THEME_ACCENTS.blue);
});

test("displayName prefers a custom name", () => {
  const profile = { id: "a", name: "🇩🇪 Germany" };
  assert.equal(displayName(profile, {}), "🇩🇪 Germany");
  assert.equal(displayName(profile, { a: { customName: "Work DE" } }), "Work DE");
});

test("chooseFastest skips disabled nodes and prefers favourites", () => {
  const profiles = [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
    { id: "c", name: "C" }
  ];
  const latency = {
    a: { ok: true, ms: 100 },
    b: { ok: true, ms: 150 },
    c: { ok: true, ms: 300 }
  };
  const ports = { a: 1, b: 2, c: 3 };
  assert.equal(chooseFastest(latency, ports, {}, profiles), "a");
  assert.equal(chooseFastest(latency, ports, { a: { disabled: true } }, profiles), "b");
  assert.equal(chooseFastest(latency, ports, { c: { favorite: true } }, profiles), "c");
  assert.equal(chooseFastest({}, ports, {}, profiles), null);
});

test("historyStats computes success rate and latency range", () => {
  const stats = historyStats([
    { ok: true, ms: 100, at: 1 },
    { ok: true, ms: 200, at: 2 },
    { ok: false, ms: null, at: 3 }
  ]);
  assert.equal(stats.checks, 3);
  assert.equal(stats.successRate, 67);
  assert.equal(stats.min, 100);
  assert.equal(stats.max, 200);
  assert.equal(stats.avg, 150);
  assert.equal(historyStats([]), null);
});

test("containerAssignment uses the default container as fallback", () => {
  const profiles = { "firefox-container-1": "de", "firefox-default": "direct" };
  assert.equal(containerAssignment(profiles, "firefox-container-1"), "de");
  assert.equal(containerAssignment(profiles, "firefox-container-9"), null);
  assert.equal(containerAssignment(profiles, undefined), "direct");
  assert.equal(containerAssignment({}, "firefox-container-1"), null);
});

test("hostFromUrl extracts a lowercase hostname", () => {
  assert.equal(hostFromUrl("https://Example.COM/path?x=1"), "example.com");
  assert.equal(hostFromUrl("not a url"), "");
});

test("hostMatchesRule supports exact, suffix and wildcard", () => {
  assert.equal(hostMatchesRule({ type: "exact", pattern: "example.com" }, "example.com"), true);
  assert.equal(hostMatchesRule({ type: "exact", pattern: "example.com" }, "a.example.com"), false);

  assert.equal(hostMatchesRule({ type: "suffix", pattern: "example.com" }, "a.example.com"), true);
  assert.equal(hostMatchesRule({ type: "suffix", pattern: "example.com" }, "example.com"), true);

  assert.equal(hostMatchesRule({ type: "wildcard", pattern: "*.example.com" }, "example.com"), true);
  assert.equal(hostMatchesRule({ type: "wildcard", pattern: "*.example.com" }, "a.example.com"), true);
  assert.equal(hostMatchesRule({ type: "wildcard", pattern: "ads.*" }, "ads.example.com"), true);
});

test("matchDomainRule prefers exact over suffix and longer patterns", () => {
  const rules = [
    { type: "suffix", pattern: "example.com", action: "direct" },
    { type: "exact", pattern: "vpn.example.com", action: "block" },
    { type: "suffix", pattern: "video.example.com", action: "profile", profileId: "de" }
  ];
  assert.equal(matchDomainRule(rules, "https://vpn.example.com/x").action, "block");
  assert.equal(matchDomainRule(rules, "https://video.example.com/x").action, "profile");
  assert.equal(matchDomainRule(rules, "https://other.example.com/x").action, "direct");
  assert.equal(matchDomainRule(rules, "https://other.org/x"), null);
});

test("refreshMinutes maps presets to minutes", () => {
  assert.equal(refreshMinutes("off"), 0);
  assert.equal(refreshMinutes("6h"), 360);
  assert.equal(refreshMinutes("12h"), 720);
  assert.equal(refreshMinutes("24h"), 1440);
  assert.equal(refreshMinutes("7d"), 10080);
  assert.equal(refreshMinutes("nonsense"), 0);
});

test("blockedProxyInfo fails closed on a dead local port", () => {
  assert.deepEqual(blockedProxyInfo(), {
    type: "socks",
    host: "127.0.0.1",
    port: 9
  });
});

test("fastestProfileId skips dead and portless nodes", () => {
  const latency = {
    a: { ok: true, ms: 300 },
    b: { ok: true, ms: 120 },
    c: { ok: false, error: "timeout" },
    d: { ok: true, ms: 50 }
  };
  assert.equal(fastestProfileId(latency, { a: 1, b: 2, c: 3 }), "b");
  assert.equal(fastestProfileId(latency, {}), null);
  assert.equal(fastestProfileId({}, { a: 1 }), null);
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
