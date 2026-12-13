/* Pure helpers shared by the background page, popup and options.
   No browser APIs here, so this file can be unit-tested with Node. */

/** Country code from a leading flag emoji: "🇩🇪 Германия" -> "DE". */
function countryCodeFromName(name) {
  if (!name) return "";
  const chars = Array.from(name.trim());
  const a = chars[0] ? chars[0].codePointAt(0) : 0;
  const b = chars[1] ? chars[1].codePointAt(0) : 0;
  const isRegional = (cp) => cp >= 0x1f1e6 && cp <= 0x1f1ff;
  if (isRegional(a) && isRegional(b)) {
    return String.fromCharCode(
      0x41 + (a - 0x1f1e6),
      0x41 + (b - 0x1f1e6)
    );
  }
  return "";
}

/** Short badge label for a profile. */
function badgeLabel(name) {
  const code = countryCodeFromName(name);
  if (code) return code;
  const latin = (name || "").match(/[A-Za-zА-Яа-я]{1,2}/);
  return latin ? latin[0].toUpperCase() : "VPN";
}

/**
 * Decide the proxy for a request.
 * Returns an object suitable for proxy.onRequest, or null for "no opinion".
 */
function proxyForProfile(ports, profileId) {
  if (!profileId) return null;
  const port = ports[profileId];
  if (!port) return null;
  return {
    type: "socks",
    host: "127.0.0.1",
    port,
    proxyDNS: true,
    username: "",
    password: ""
  };
}

/** Auto-refresh presets in minutes; 0 means "manual only". */
const REFRESH_INTERVALS = {
  off: 0,
  "6h": 360,
  "12h": 720,
  "24h": 1440,
  "7d": 10080
};

function refreshMinutes(value) {
  const minutes = REFRESH_INTERVALS[value];
  return Number.isFinite(minutes) ? minutes : 0;
}

/** Hostname from a URL, lowercased; empty string when unavailable. */
function hostFromUrl(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch (_) {
    return "";
  }
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Does a domain rule match this host? */
function hostMatchesRule(rule, host) {
  if (!rule || !host) return false;
  const pattern = String(rule.pattern || "").trim().toLowerCase().replace(/^\./, "");
  if (!pattern) return false;

  if (rule.type === "exact") return host === pattern;
  if (rule.type === "suffix") return host === pattern || host.endsWith("." + pattern);
  if (rule.type === "wildcard") {
    if (pattern.startsWith("*.")) {
      const base = pattern.slice(2);
      return host === base || host.endsWith("." + base);
    }
    const source = "^" + pattern.split("*").map(escapeRegExp).join(".*") + "$";
    return new RegExp(source).test(host);
  }
  return false;
}

const DOMAIN_RULE_WEIGHT = { exact: 3, wildcard: 2, suffix: 1 };

/** Best matching rule: exact > wildcard > suffix, then the longer pattern. */
function matchDomainRule(rules, url) {
  const host = hostFromUrl(url);
  if (!host) return null;

  let best = null;
  for (const rule of rules || []) {
    if (!hostMatchesRule(rule, host)) continue;
    if (
      !best ||
      DOMAIN_RULE_WEIGHT[rule.type] > DOMAIN_RULE_WEIGHT[best.type] ||
      (DOMAIN_RULE_WEIGHT[rule.type] === DOMAIN_RULE_WEIGHT[best.type] &&
        rule.pattern.length > best.pattern.length)
    ) {
      best = rule;
    }
  }
  return best;
}

/** Accent palette shared by the popup and the settings page. */
const THEME_ACCENTS = {
  blue: "#4f8cff",
  green: "#39b96a",
  purple: "#9b6dff",
  orange: "#f0a03c",
  red: "#f06a6a",
  teal: "#22b8b0"
};

function themeAccentColor(name) {
  return THEME_ACCENTS[name] || THEME_ACCENTS.blue;
}

/** Per-node user preferences: favorite, hidden, disabled, custom name. */
function prefsOf(profilePrefs, profileId) {
  return (profilePrefs && profilePrefs[profileId]) || {};
}

function displayName(profile, profilePrefs) {
  const prefs = prefsOf(profilePrefs, profile.id);
  return (prefs.customName || "").trim() || profile.name;
}

function isFavorite(profile, profilePrefs) {
  return Boolean(prefsOf(profilePrefs, profile.id).favorite);
}

function isHidden(profile, profilePrefs) {
  return Boolean(prefsOf(profilePrefs, profile.id).hidden);
}

function isDisabled(profile, profilePrefs) {
  return Boolean(prefsOf(profilePrefs, profile.id).disabled);
}

/** Fastest usable node; favourite nodes win when at least one is alive. */
function chooseFastest(latency, ports, profilePrefs, profiles) {
  const byId = new Map((profiles || []).map((profile) => [profile.id, profile]));
  const alive = [];
  for (const [profileId, item] of Object.entries(latency || {})) {
    if (!item || !item.ok || !ports[profileId]) continue;
    const profile = byId.get(profileId);
    if (profile && isDisabled(profile, profilePrefs)) continue;
    alive.push({ id: profileId, ms: item.ms || Infinity });
  }
  if (!alive.length) return null;

  const favourites = alive.filter((entry) => {
    const profile = byId.get(entry.id);
    return profile ? isFavorite(profile, profilePrefs) : false;
  });
  const pool = favourites.length ? favourites : alive;
  pool.sort((a, b) => a.ms - b.ms);
  return pool[0].id;
}

/** Compact statistics for one node's latency history. */
function historyStats(entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) return null;
  const successful = list.filter((entry) => entry.ok && Number.isFinite(entry.ms));
  const values = successful.map((entry) => entry.ms);
  return {
    checks: list.length,
    successRate: Math.round((successful.length / list.length) * 100),
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
    avg: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null,
    lastAt: list[list.length - 1].at || null
  };
}

/** LAN/localhost/private addresses that must never go through a proxy. */
function isPrivateHost(host) {
  const value = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!value) return false;
  if (value === "localhost" || value.endsWith(".localhost") || value.endsWith(".local")) return true;
  if (value === "::1" || value.startsWith("fe80:") || value.startsWith("fc") || value.startsWith("fd")) {
    return true;
  }
  const octets = value.split(".");
  if (octets.length !== 4 || octets.some((part) => !/^\d+$/.test(part))) return false;
  const [a, b] = octets.map(Number);
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

function ipv4ToInt(ip) {
  const parts = String(ip || "").split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function ipInCidr(ip, cidr) {
  const [network, bitsText] = String(cidr || "").split("/");
  const bits = bitsText === undefined ? 32 : Number(bitsText);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const ipValue = ipv4ToInt(ip);
  const networkValue = ipv4ToInt(network);
  if (ipValue === null || networkValue === null) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipValue & mask) === (networkValue & mask);
}

/** True when the host must bypass the proxy: private ranges or user CIDRs. */
function isBypassedHost(host, cidrs) {
  if (isPrivateHost(host)) return true;
  if (!Array.isArray(cidrs)) return false;
  return cidrs.some((cidr) => ipInCidr(host, cidr));
}

/** Merge profiles from several sources, keeping the highest-priority copy. */
function mergeSourceProfiles(sources, collected) {
  const ordered = [...(sources || [])].sort((a, b) => (a.priority || 0) - (b.priority || 0));
  const seen = new Set();
  const merged = [];
  for (const source of ordered) {
    for (const profile of collected[source.id] || []) {
      if (seen.has(profile.id)) continue;
      seen.add(profile.id);
      merged.push({ ...profile, sourceId: source.id, sourceName: source.name || "" });
    }
  }
  return merged;
}

/** Deterministic JSON for checksums (object keys are sorted). */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** SHA-256 hex digest of a string (used for backup checksums). */
async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Cooldown check for repeated notifications. */
function shouldNotify(lastAt, now, cooldownMs) {
  if (!lastAt) return true;
  return now - lastAt >= cooldownMs;
}

/** Value assigned to a container, with the default container as fallback. */
function containerAssignment(containerProfiles, cookieStoreId) {
  if (!containerProfiles) return null;
  const id = cookieStoreId || "firefox-default";
  return containerProfiles[id] || null;
}

/** Fail-closed proxy: a dead local port blocks the request instead of leaking. */
function blockedProxyInfo() {
  return { type: "socks", host: "127.0.0.1", port: 9 };
}

/** Profile with the lowest measured latency that still has a local port. */
function fastestProfileId(latency, ports) {
  let best = null;
  let bestMs = Infinity;
  for (const [profileId, item] of Object.entries(latency || {})) {
    if (!item || !item.ok || !ports[profileId]) continue;
    const ms = item.ms || Infinity;
    if (ms < bestMs) {
      bestMs = ms;
      best = profileId;
    }
  }
  return best;
}

function proxyForTab(tabProfiles, ports, tabId) {
  if (tabId === undefined || tabId === null || tabId < 0) return null;
  const profileId = tabProfiles.get ? tabProfiles.get(tabId) : tabProfiles[tabId];
  return proxyForProfile(ports, profileId);
}

/** Decode a subscription body: plain link list or a base64 blob of links. */
function decodeSubscription(body) {
  const text = String(body || "").trim();
  if (!text) return [];
  const looksLikeLinks = text.includes("://");
  if (looksLikeLinks) return splitLinks(text);
  try {
    const binary = atob(text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const decoded = new TextDecoder("utf-8").decode(bytes);
    if (decoded.includes("://")) return splitLinks(decoded);
  } catch (_) {
    /* not base64, fall through */
  }
  return [];
}

function splitLinks(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && line.includes("://") && !line.startsWith("#"));
}

/** Human-readable name from a share link (URL fragment). */
function nameFromLink(link, index) {
  const hashIndex = link.indexOf("#");
  if (hashIndex >= 0) {
    try {
      const name = decodeURIComponent(link.slice(hashIndex + 1)).trim();
      if (name) return name;
    } catch (_) {
      /* ignore malformed escapes */
    }
  }
  return `Сервер ${index}`;
}

/** Stable profile id derived from the link itself. */
async function profileIdForLink(link) {
  const data = new TextEncoder().encode(link);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}


/** Format a messages.json entry the way browser.i18n does. */
function formatI18nEntry(entry, substitutions) {
  const values = Array.isArray(substitutions)
    ? substitutions
    : substitutions == null
      ? []
      : [substitutions];
  let text = entry.message || "";
  for (const [name, definition] of Object.entries(entry.placeholders || {})) {
    const index = Number(String(definition.content).replace("$", "")) - 1;
    text = text.split("$" + name + "$").join(values[index] ?? "");
  }
  return text.replace(/\$(\d)/g, (match, index) => values[Number(index) - 1] ?? match);
}

/** Localized string. Uses the manual language override when it is loaded. */
function i18n(key, substitutions) {
  const table = typeof globalThis !== "undefined" ? globalThis.__i18nMessages : null;
  if (table && table[key]) return formatI18nEntry(table[key], substitutions);

  const api =
    (typeof browser !== "undefined" && browser.i18n) ||
    (typeof chrome !== "undefined" && chrome.i18n) ||
    null;
  if (!api || !api.getMessage) return key;
  return api.getMessage(key, substitutions) || key;
}

/** Fill text/placeholder/title of elements marked with data-i18n* attributes. */
function localizeDocument(root) {
  const scope = root || document;
  scope.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = i18n(element.dataset.i18n);
  });
  scope.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.placeholder = i18n(element.dataset.i18nPlaceholder);
  });
  scope.querySelectorAll("[data-i18n-title]").forEach((element) => {
    element.title = i18n(element.dataset.i18nTitle);
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    countryCodeFromName,
    badgeLabel,
    proxyForTab,
    proxyForProfile,
    blockedProxyInfo,
    fastestProfileId,
    REFRESH_INTERVALS,
    refreshMinutes,
    hostFromUrl,
    hostMatchesRule,
    containerAssignment,
    THEME_ACCENTS,
    themeAccentColor,
    prefsOf,
    displayName,
    isFavorite,
    isHidden,
    isDisabled,
    chooseFastest,
    historyStats,
    sha256Hex,
    shouldNotify,
    isPrivateHost,
    ipInCidr,
    isBypassedHost,
    mergeSourceProfiles,
    canonicalJson,
    matchDomainRule,
    decodeSubscription,
    splitLinks,
    nameFromLink,
    i18n,
    localizeDocument
  };
}
