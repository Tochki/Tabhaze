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
function proxyForTab(tabProfiles, ports, tabId) {
  if (tabId === undefined || tabId === null || tabId < 0) return null;
  const profileId = tabProfiles.get ? tabProfiles.get(tabId) : tabProfiles[tabId];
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

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    countryCodeFromName,
    badgeLabel,
    proxyForTab,
    decodeSubscription,
    splitLinks,
    nameFromLink
  };
}
