/* Tabhaze background page: talks to the native host, keeps tab -> profile
   assignments and answers proxy.onRequest with a per-tab SOCKS port. */

const HOST_NAME = "tabhaze";
// Containers are implemented but disabled until verified in a real browser.
const CONTAINERS_ENABLED = false;

// Resolved from the bottom of this file; the proxy listener may run earlier.
let resolveStateReady;
let resolveApplyReady;
const stateReady = new Promise((resolve) => (resolveStateReady = resolve));
const applyReady = new Promise((resolve) => (resolveApplyReady = resolve));

const state = {
  profiles: [], // [{id, name, link}]
  ports: {}, // profileId -> local SOCKS port
  tabProfiles: new Map(), // tabId -> profileId
  subscriptionUrls: [],
  skipped: [],
  hostError: null,
  running: false,
  lastRefresh: null,
  latency: {}, // profileId -> {ok, ms, error, at}
  latencyError: null,
  autoRefresh: "off",
  refreshOnStart: true,
  domainRules: [], // [{id, pattern, type, action, profileId}]
  containerProfiles: {}, // cookieStoreId -> profileId | "direct" | "block" | "auto"
  manualProfiles: [], // imported Xray outbounds, kept across subscription refreshes
  profilePrefs: {}, // profileId -> {favorite, hidden, disabled, customName}
  history: {} // profileId -> [{at, ok, ms}]
};

let testing = false;

/* ---------------------------------------------------------------- proxy --- */

// Firefox may suspend this page and wake it up for a proxy request, so the
// listener waits for the persisted state instead of answering from an empty map.
browser.proxy.onRequest.addListener(
  (details) => {
    const tabId = details.tabId;
    if (tabId === undefined || tabId === null || tabId < 0) return null;
    return stateReady.then(() => {
      if (
        state.tabProfiles.size === 0 &&
        !state.domainRules.length &&
        !(CONTAINERS_ENABLED && Object.keys(state.containerProfiles).length)
      ) {
        return null;
      }

      // Container assignment wins over everything else (feature flag).
      const containerValue = CONTAINERS_ENABLED
        ? containerAssignment(state.containerProfiles, details.cookieStoreId)
        : null;
      if (containerValue) {
        if (containerValue === "direct") return { type: "direct" };
        if (containerValue === "block") return blockedProxyInfo();
        const containerProfile =
          containerValue === "auto"
            ? fastestProfileId(state.latency, state.ports)
            : containerValue;
        return proxyForProfile(state.ports, containerProfile) || blockedProxyInfo();
      }

      const assigned = state.tabProfiles.has(tabId);
      const proxy = proxyForProfile(state.ports, resolveAssignment(tabId));
      if (proxy) return proxy;

      if (assigned) {
        // Assigned to a profile, but Xray is not up yet: wait for apply, then
        // fail closed with a dead local port rather than leaking traffic.
        return applyReady.then(
          () => proxyForProfile(state.ports, resolveAssignment(tabId)) || blockedProxyInfo()
        );
      }

      const rule = matchDomainRule(state.domainRules, details.url);
      if (rule) return proxyForRule(rule);
      return { type: "direct" };
    });
  },
  { urls: ["<all_urls>"] }
);

/* ------------------------------------------------------------ persistence --- */

async function loadState() {
  const stored = await browser.storage.local.get({
    profiles: [],
    ports: {},
    subscriptionUrls: [],
    lastRefresh: null,
    skipped: [],
    latency: {},
    latencyError: null,
    tabProfiles: {},
    autoRefresh: "off",
    refreshOnStart: true,
    domainRules: [],
    containerProfiles: {},
    manualProfiles: [],
    profilePrefs: {},
    history: {}
  });
  state.profiles = stored.profiles || [];
  state.ports = stored.ports || {};
  state.subscriptionUrls = stored.subscriptionUrls || [];
  state.skipped = stored.skipped || [];
  state.lastRefresh = stored.lastRefresh;
  state.latency = stored.latency || {};
  state.latencyError = stored.latencyError || null;
  state.autoRefresh = stored.autoRefresh || "off";
  state.refreshOnStart = stored.refreshOnStart !== false;
  state.domainRules = Array.isArray(stored.domainRules) ? stored.domainRules : [];
  state.containerProfiles =
    stored.containerProfiles && typeof stored.containerProfiles === "object"
      ? stored.containerProfiles
      : {};
  state.manualProfiles = Array.isArray(stored.manualProfiles) ? stored.manualProfiles : [];
  state.profilePrefs =
    stored.profilePrefs && typeof stored.profilePrefs === "object" ? stored.profilePrefs : {};
  state.history = stored.history && typeof stored.history === "object" ? stored.history : {};

  state.tabProfiles = new Map();
  state.tabOrigins = new Map();
  for (const [tabId, entry] of Object.entries(stored.tabProfiles || {})) {
    const profileId = typeof entry === "string" ? entry : entry.profileId;
    if (!profileId) continue;
    state.tabProfiles.set(Number(tabId), profileId);
    if (entry && entry.origin) state.tabOrigins.set(Number(tabId), entry.origin);
  }
}

async function saveState() {
  await browser.storage.local.set({
    profiles: state.profiles,
    ports: state.ports,
    subscriptionUrls: state.subscriptionUrls,
    skipped: state.skipped,
    lastRefresh: state.lastRefresh,
    profiles: allProfiles(),
    latency: state.latency,
    latencyError: state.latencyError,
    autoRefresh: state.autoRefresh,
    refreshOnStart: state.refreshOnStart,
    domainRules: state.domainRules,
    containerProfiles: state.containerProfiles,
    manualProfiles: state.manualProfiles,
    profilePrefs: state.profilePrefs,
    history: state.history,
    tabProfiles: Object.fromEntries(
      [...state.tabProfiles].map(([tabId, profileId]) => [
        tabId,
        { profileId, origin: state.tabOrigins.get(tabId) || "" }
      ])
    )
  });
  await saveTabProfiles();
}

async function saveTabProfiles() {
  await browser.storage.local.set({
    tabProfiles: Object.fromEntries(
      [...state.tabProfiles].map(([tabId, profileId]) => [
        tabId,
        { profileId, origin: state.tabOrigins.get(tabId) || "" }
      ])
    )
  });
}

/* --------------------------------------------------------------- native --- */

let nativePort = null;
let nativeQueue = Promise.resolve();

function connectNative() {
  const port = browser.runtime.connectNative(HOST_NAME);
  port.onDisconnect.addListener(() => {
    if (nativePort === port) nativePort = null;
  });
  return port;
}

// One long-lived native connection: keeps the helper (and the detached Xray
// process) alive between commands and avoids a process spawn per request.
function sendToHost(cmd, payload = {}, timeoutMs = 20000) {
  nativeQueue = nativeQueue.then(() => sendOnce(cmd, payload, timeoutMs));
  return nativeQueue;
}

function sendOnce(cmd, payload, timeoutMs) {
  return new Promise((resolve) => {
    let port;
    try {
      if (!nativePort) nativePort = connectNative();
      port = nativePort;
    } catch (error) {
      resolve({ ok: false, error: i18n("helperStartFailed", [error.message]) });
      return;
    }

    let finished = false;
    const timer = setTimeout(() => finish({ ok: false, error: i18n("helperTimeout") }, true), timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      try {
        port.onMessage.removeListener(onMessage);
      } catch (_) {
        /* port gone */
      }
      try {
        port.onDisconnect.removeListener(onDisconnect);
      } catch (_) {
        /* port gone */
      }
    }

    function finish(result, dropPort = false) {
      if (finished) return;
      finished = true;
      cleanup();
      if (dropPort && nativePort === port) {
        nativePort = null;
        try {
          port.disconnect();
        } catch (_) {
          /* already gone */
        }
      }
      resolve(result);
    }

    function onMessage(message) {
      finish(message);
    }

    function onDisconnect() {
      if (nativePort === port) nativePort = null;
      const error = browser.runtime.lastError;
      finish({
        ok: false,
        error:
          (error && error.message) ||
          i18n("helperDisconnected")
      });
    }

    port.onMessage.addListener(onMessage);
    port.onDisconnect.addListener(onDisconnect);
    try {
      port.postMessage({ cmd, ...payload });
    } catch (error) {
      finish({ ok: false, error: error.message }, true);
    }
  });
}

function allProfiles() {
  return [...state.profiles, ...state.manualProfiles];
}

function fastestId() {
  return chooseFastest(state.latency, state.ports, state.profilePrefs, allProfiles());
}

async function applyProfiles() {
  const profiles = allProfiles().filter((profile) => !isDisabled(profile, state.profilePrefs));
  if (!profiles.length) {
    state.ports = {};
    state.hostError = null;
    await saveState();
    return { ok: true };
  }

  const result = await sendToHost("apply", { profiles }, 30000);
  if (!result.ok) {
    state.hostError = result.error || i18n("applyFailed");
    state.ports = {};
    await saveState();
    return result;
  }

  state.ports = {};
  for (const profile of result.profiles || []) {
    state.ports[profile.id] = profile.port;
  }
  state.skipped = result.skipped || [];
  state.hostError = null;
  state.running = true;
  await saveState();
  await refreshBadges();
  measureLatency().catch(() => {}); // fire and forget: UI updates when done
  return result;
}

let latencyRun = null;

function measureLatency() {
  if (latencyRun) return latencyRun;
  if (!allProfiles().length || !Object.keys(state.ports).length) return Promise.resolve(null);
  testing = true;
  latencyRun = (async () => {
    try {
      const result = await sendToHost("test", {}, 150000);
      if (!result.ok) {
        state.latencyError = result.error || i18n("pingFailed");
        await saveState();
        return result;
      }
      const latency = {};
      for (const item of result.results || []) {
        latency[item.id] = {
          ok: Boolean(item.ok),
          ms: item.ms || null,
          error: item.error || null,
          at: Date.now()
        };
      }
      state.latency = latency;
      state.latencyError = null;

      const now = Date.now();
      const history = { ...state.history };
      for (const [profileId, item] of Object.entries(latency)) {
        const entries = Array.isArray(history[profileId]) ? history[profileId].slice(-29) : [];
        entries.push({ at: now, ok: item.ok, ms: item.ms || null });
        history[profileId] = entries;
      }
      const known = new Set(allProfiles().map((profile) => profile.id));
      state.history = Object.fromEntries(
        Object.entries(history).filter(([profileId]) => known.has(profileId))
      );

      await saveState();
      return result;
    } finally {
      testing = false;
      latencyRun = null;
    }
  })();
  return latencyRun;
}

/* --------------------------------------------------------- subscriptions --- */

async function fetchSubscription(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: { "User-Agent": "tabhaze/0.1" }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function refreshSubscriptions() {
  const urls = state.subscriptionUrls.filter(Boolean);
  if (!urls.length) {
    state.subscriptionError = i18n("noSubscription");
    await saveState();
    return { ok: false, error: state.subscriptionError };
  }

  const byId = new Map();
  const errors = [];

  for (const url of urls) {
    try {
      // The native host downloads the subscription itself (with a client
      // User-Agent), so panels return their full Xray configs instead of a
      // stripped-down link list. That is what makes most nodes actually work.
      const viaHost = await sendToHost("profiles", { url }, 90000);
      if (viaHost.ok) {
        for (const profile of viaHost.profiles || []) {
          const id = profile.key || (await profileIdForLink(profile.name + Math.random()));
          if (!byId.has(id)) {
            byId.set(id, { id, name: profile.name, outbound: profile.outbound });
          }
        }
        continue;
      }
      const body = await fetchSubscription(url);
      const links = decodeSubscription(body);
      if (!links.length) throw new Error(viaHost.error || i18n("emptySubscription"));
      for (let index = 0; index < links.length; index += 1) {
        const link = links[index];
        const id = await profileIdForLink(link);
        if (!byId.has(id)) {
          byId.set(id, { id, name: nameFromLink(link, index + 1), link });
        }
      }
    } catch (error) {
      errors.push(error.message || String(error));
    }
  }

  const profiles = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));

  if (!profiles.length) {
    state.subscriptionError =
      (errors.join("; ") || i18n("emptySubscription")) + ". " + i18n("checkLink");
    await saveState();
    return { ok: false, error: state.subscriptionError };
  }

  state.profiles = profiles;
  state.lastRefresh = Date.now();
  state.subscriptionError = errors.length ? errors.join("; ") : null;
  await saveState();
  return applyProfiles();
}

/* ----------------------------------------------------------------- tabs --- */

function proxyForRule(rule) {
  if (!rule) return { type: "direct" };
  if (rule.action === "direct") return { type: "direct" };
  if (rule.action === "block") return blockedProxyInfo();
  if (rule.action === "fastest") {
    const fastest = fastestId();
    return proxyForProfile(state.ports, fastest) || blockedProxyInfo();
  }
  return proxyForProfile(state.ports, rule.profileId) || blockedProxyInfo();
}

function resolveAssignment(tabId) {
  const assigned = state.tabProfiles.get(tabId);
  if (!assigned) return null;
  return assigned === "auto" ? fastestId() : assigned;
}

async function setTabProfile(tabId, profileId) {
  if (profileId) {
    state.tabProfiles.set(tabId, profileId);
    try {
      const tab = await browser.tabs.get(tabId);
      if (tab && tab.url) state.tabOrigins.set(tabId, new URL(tab.url).origin);
    } catch (_) {
      /* about:blank and friends have no origin */
    }
  } else {
    state.tabProfiles.delete(tabId);
    state.tabOrigins.delete(tabId);
  }
  await saveTabProfiles();
  await updateBadge(tabId);
  return { ok: true };
}

async function updateBadge(tabId) {
  const assigned = state.tabProfiles.get(tabId);
  const profileId = assigned === "auto" ? fastestId() : assigned;
  const profile = allProfiles().find((item) => item.id === profileId);
  try {
    if (assigned === "auto" && profile && state.ports[profile.id]) {
      await browser.action.setBadgeText({ tabId, text: "⚡" });
      await browser.action.setBadgeBackgroundColor({ tabId, color: "#2e7d32" });
      await browser.action.setTitle({
        tabId,
        title: `${i18n("fastest")}: ${profile.name}`
      });
    } else if (profile && state.ports[profile.id]) {
      await browser.action.setBadgeText({ tabId, text: badgeLabel(profile.name) });
      await browser.action.setBadgeBackgroundColor({ tabId, color: "#2e7d32" });
      await browser.action.setTitle({
        tabId,
        title: `Tabhaze: ${profile.name}`
      });
    } else {
      await browser.action.setBadgeText({ tabId, text: "" });
      await browser.action.setTitle({ tabId, title: "Tabhaze" });
    }
  } catch (_) {
    /* tab may be gone */
  }
}

async function refreshBadges() {
  const tabs = await browser.tabs.query({});
  for (const tab of tabs) {
    if (tab.id !== undefined) await updateBadge(tab.id);
  }
}

browser.tabs.onRemoved.addListener(async (tabId) => {
  state.tabOrigins.delete(tabId);
  if (state.tabProfiles.delete(tabId)) await saveTabProfiles();
});

browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  // Firefox drops per-tab badge text on some navigations; re-apply it.
  if (changeInfo.status === "complete" || changeInfo.url) updateBadge(tabId);
});

browser.tabs.onReplaced.addListener(async (addedTabId, removedTabId) => {
  const profileId = state.tabProfiles.get(removedTabId);
  if (!profileId) return;
  state.tabProfiles.delete(removedTabId);
  state.tabProfiles.set(addedTabId, profileId);
  const origin = state.tabOrigins.get(removedTabId);
  state.tabOrigins.delete(removedTabId);
  if (origin) state.tabOrigins.set(addedTabId, origin);
  await saveTabProfiles();
  await updateBadge(addedTabId);
});

browser.tabs.onActivated.addListener(({ tabId }) => {
  updateBadge(tabId);
});

/* ------------------------------------------------------------- messaging --- */

const REFRESH_ALARM = "tabhaze-refresh";
const RETRY_ALARM = "tabhaze-refresh-retry";
let refreshRetries = 0;

async function scheduleRefresh() {
  if (!browser.alarms) return;
  await browser.alarms.clear(REFRESH_ALARM);
  const minutes = refreshMinutes(state.autoRefresh);
  if (minutes > 0) {
    browser.alarms.create(REFRESH_ALARM, { delayInMinutes: minutes, periodInMinutes: minutes });
  }
}

async function runScheduledRefresh() {
  if (!state.subscriptionUrls.length) return;
  const result = await refreshSubscriptions();
  if (result && result.ok === false) {
    if (refreshRetries < 3) {
      refreshRetries += 1;
      browser.alarms.create(RETRY_ALARM, { delayInMinutes: 5 * 2 ** (refreshRetries - 1) });
    }
  } else {
    refreshRetries = 0;
    await browser.alarms.clear(RETRY_ALARM);
  }
}

browser.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === REFRESH_ALARM) {
    refreshRetries = 0;
    runScheduledRefresh().catch(() => {});
  } else if (alarm.name === RETRY_ALARM) {
    runScheduledRefresh().catch(() => {});
  }
});

function protectionStatus() {
  if (!allProfiles().length) return "stopped";
  if (state.hostError || !Object.keys(state.ports).length) return "degraded";
  return "protected";
}

function publicState(tabId) {
  return {
    ports: state.ports,
    running: state.running,
    hostError: state.hostError,
    subscriptionError: state.subscriptionError || null,
    skipped: state.skipped,
    subscriptionUrls: state.subscriptionUrls,
    lastRefresh: state.lastRefresh,
    profiles: allProfiles(),
    latency: state.latency,
    latencyError: state.latencyError,
    protection: protectionStatus(),
    testing,
    tabProfileId: tabId !== undefined ? state.tabProfiles.get(tabId) || null : null
  };
}

browser.runtime.onMessage.addListener(async (message) => {
  await applyReady;
  switch (message.cmd) {
    case "getState":
      return { ok: true, ...publicState(message.tabId) };

    case "setTabProfile":
      await setTabProfile(message.tabId, message.profileId || null);
      return { ok: true, ...publicState(message.tabId) };

    case "refresh":
      return { ok: true, ...(await refreshSubscriptions()), ...publicState() };

    case "apply":
      return { ok: true, ...(await applyProfiles()), ...publicState() };

    case "xrayCheck":
      return { ...(await sendToHost("xrayCheck", {}, 40000)), ...publicState() };

    case "xrayUpdate":
      return { ...(await sendToHost("xrayUpdate", {}, 360000)), ...publicState() };

    case "importJson": {
      const result = await sendToHost(
        "importJson",
        { raw: String(message.raw || ""), name: String(message.name || "") },
        30000
      );
      if (!result.ok) return { ...result, ...publicState() };
      const existing = new Set(state.manualProfiles.map((item) => item.id));
      let imported = 0;
      for (const profile of result.profiles || []) {
        if (existing.has(profile.key)) continue;
        state.manualProfiles.push({ id: profile.key, name: profile.name, outbound: profile.outbound });
        imported += 1;
      }
      await saveState();
      await applyProfiles();
      return {
        ok: true,
        imported,
        warnings: result.warnings || [],
        ...publicState()
      };
    }

    case "deleteManualProfile":
      state.manualProfiles = state.manualProfiles.filter((item) => item.id !== message.id);
      await saveState();
      await applyProfiles();
      return { ok: true, ...publicState() };

    case "setProfilePref": {
      const profileId = String(message.id || "");
      if (!profileId) return { ok: false, error: "profile id is required", ...publicState() };
      const patch = message.patch && typeof message.patch === "object" ? message.patch : {};
      const current = { ...(state.profilePrefs[profileId] || {}) };
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === false || value === "") delete current[key];
        else current[key] = value;
      }
      if (Object.keys(current).length) state.profilePrefs[profileId] = current;
      else delete state.profilePrefs[profileId];
      await saveState();
      if ("disabled" in patch) await applyProfiles();
      return { ok: true, ...publicState() };
    }

    case "hideDeadNodes": {
      for (const [profileId, item] of Object.entries(state.latency)) {
        if (item && item.ok === false) {
          state.profilePrefs[profileId] = { ...(state.profilePrefs[profileId] || {}), hidden: true };
        }
      }
      await saveState();
      return { ok: true, ...publicState() };
    }

    case "clearHistory":
      state.history = {};
      await saveState();
      return { ok: true, ...publicState() };

    case "setContainerProfile": {
      const cookieStoreId = String(message.cookieStoreId || "");
      if (!cookieStoreId) return { ok: false, error: "cookieStoreId is required", ...publicState() };
      if (!message.value) delete state.containerProfiles[cookieStoreId];
      else state.containerProfiles[cookieStoreId] = String(message.value);
      await saveState();
      return { ok: true, ...publicState() };
    }

    case "addDomainRule": {
      const pattern = String(message.pattern || "").trim().toLowerCase();
      const type = ["exact", "wildcard", "suffix"].includes(message.type) ? message.type : "exact";
      const action = ["profile", "direct", "block", "fastest"].includes(message.action)
        ? message.action
        : "direct";
      if (!pattern) return { ok: false, error: "pattern is required", ...publicState() };
      const rule = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        pattern,
        type,
        action,
        profileId: action === "profile" ? String(message.profileId || "") : undefined
      };
      state.domainRules = state.domainRules.filter(
        (item) => !(item.pattern === pattern && item.type === type)
      );
      state.domainRules.push(rule);
      await saveState();
      return { ok: true, ...publicState() };
    }

    case "deleteDomainRule":
      state.domainRules = state.domainRules.filter((item) => item.id !== message.id);
      await saveState();
      return { ok: true, ...publicState() };

    case "setAutoRefresh":
      state.autoRefresh = message.value || "off";
      state.refreshOnStart = message.onStart !== false;
      await saveState();
      await scheduleRefresh();
      return { ok: true, ...publicState() };

    case "diagnose":
      return { ...(await sendToHost("diagnose", { port: message.port }, 60000)), ...publicState() };

    case "refreshNow":
      return { ...(await runScheduledRefresh()), ...publicState() };

    case "saveSubscriptions":
      state.subscriptionUrls = (message.urls || []).filter(Boolean);
      await saveState();
      return { ok: true, ...publicState() };

    case "test": {
      const result = await measureLatency();
      return { ...(result || { ok: false, error: i18n("noData") }), ...publicState() };
    }

    case "ping": {
      const result = await sendToHost("ping", {}, 10000);
      return { ...result, ...publicState() };
    }

    case "stop":
      await sendToHost("stop");
      state.ports = {};
      state.running = false;
      await saveState();
      return { ok: true, ...publicState() };

    default:
      return { ok: false, error: `unknown command ${message.cmd}` };
  }
});

/* ----------------------------------------------------------------- boot --- */

async function pruneAssignments() {
  for (const [tabId] of [...state.tabProfiles]) {
    let tab = null;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (_) {
      tab = null;
    }
    const origin = state.tabOrigins.get(tabId);
    let actual = null;
    try {
      if (tab && tab.url) actual = new URL(tab.url).origin;
    } catch (_) {
      actual = null;
    }
    if (!tab || (origin && actual && origin !== actual)) {
      state.tabProfiles.delete(tabId);
      state.tabOrigins.delete(tabId);
    }
  }
}

async function boot() {
  await loadState();
  await pruneAssignments();
  await saveTabProfiles();
  await refreshBadges();
}

boot().then(resolveStateReady, resolveStateReady);
stateReady
  .then(async () => {
    if (state.profiles.length) {
      await applyProfiles();
    } else if (state.subscriptionUrls.length) {
      await refreshSubscriptions();
    }
  })
  .then(async () => {
    await scheduleRefresh();
    if (state.refreshOnStart && state.subscriptionUrls.length) {
      runScheduledRefresh().catch(() => {});
    }
  })
  .then(resolveApplyReady, resolveApplyReady);
