/* Tabhaze for Chrome: one country for the whole browser (Chrome has no
   per-tab proxy API), backed by the same native host as the Firefox build. */

importScripts("lib.js");

const HOST_NAME = "tabhaze";

const state = {
  profiles: [],
  ports: {},
  activeId: null,
  subscriptionUrls: [],
  latency: {},
  hostError: null,
  subscriptionError: null,
  lastRefresh: null,
  testing: false
};

/* -------------------------------------------------------------- helpers --- */

function api(fn, ...args) {
  return new Promise((resolve, reject) => {
    fn(...args, (result) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(result);
    });
  });
}

async function loadState() {
  const stored = await api(chrome.storage.local.get, {
    profiles: [],
    ports: {},
    activeId: null,
    subscriptionUrls: [],
    latency: {},
    lastRefresh: null
  });
  Object.assign(state, {
    profiles: stored.profiles || [],
    ports: stored.ports || {},
    activeId: stored.activeId || null,
    subscriptionUrls: stored.subscriptionUrls || [],
    latency: stored.latency || {},
    lastRefresh: stored.lastRefresh || null
  });
}

async function saveState() {
  await api(chrome.storage.local.set, {
    profiles: state.profiles,
    ports: state.ports,
    activeId: state.activeId,
    subscriptionUrls: state.subscriptionUrls,
    latency: state.latency,
    lastRefresh: state.lastRefresh
  });
}

/* --------------------------------------------------------------- native --- */

let nativePort = null;
let nativeQueue = Promise.resolve();

function connectNative() {
  const port = chrome.runtime.connectNative(HOST_NAME);
  port.onDisconnect.addListener(() => {
    if (nativePort === port) nativePort = null;
  });
  return port;
}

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
      resolve({ ok: false, error: `Helper failed to start: ${error.message}` });
      return;
    }

    let finished = false;
    const timer = setTimeout(() => finish({ ok: false, error: "Helper did not respond in time" }, true), timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      try { port.onMessage.removeListener(onMessage); } catch (_) {}
      try { port.onDisconnect.removeListener(onDisconnect); } catch (_) {}
    }
    function finish(result, dropPort = false) {
      if (finished) return;
      finished = true;
      cleanup();
      if (dropPort && nativePort === port) {
        nativePort = null;
        try { port.disconnect(); } catch (_) {}
      }
      resolve(result);
    }
    function onMessage(message) { finish(message); }
    function onDisconnect() {
      if (nativePort === port) nativePort = null;
      finish({ ok: false, error: "No connection to the helper. Is it installed? See README." });
    }

    port.onMessage.addListener(onMessage);
    port.onDisconnect.addListener(onDisconnect);
    try { port.postMessage({ cmd, ...payload }); }
    catch (error) { finish({ ok: false, error: error.message }, true); }
  });
}

/* ---------------------------------------------------------------- proxy --- */

function resolvedActiveId() {
  if (state.activeId === "auto") {
    return chooseFastest(state.latency, state.ports, {}, state.profiles);
  }
  return state.activeId;
}

async function applyProxy() {
  const activeId = resolvedActiveId();
  if (!activeId || !state.ports[activeId]) {
    await api(chrome.proxy.settings.set, { value: { mode: "direct" } });
    await api(chrome.action.setBadgeText, { text: "" });
    return;
  }
  const profile = state.profiles.find((item) => item.id === activeId);
  await api(chrome.proxy.settings.set, {
    value: {
      mode: "fixed_servers",
      rules: {
        singleProxy: { scheme: "socks5", host: "127.0.0.1", port: state.ports[activeId] },
        bypassList: ["localhost", "127.0.0.1"]
      }
    }
  });
  const label = state.activeId === "auto" ? "⚡" : badgeLabel(profile ? profile.name : "");
  await api(chrome.action.setBadgeBackgroundColor, { color: "#2e7d32" });
  await api(chrome.action.setBadgeText, { text: label });
}

async function setActive(profileId) {
  state.activeId = profileId || null;
  await saveState();
  await applyProxy();
  return publicState();
}

/* --------------------------------------------------------- subscriptions --- */

async function fetchProfiles(url) {
  const viaHost = await sendToHost("profiles", { url }, 90000);
  if (viaHost.ok) return viaHost.profiles || [];
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.text();
  const links = decodeSubscription(body);
  const out = [];
  for (let index = 0; index < links.length; index += 1) {
    out.push({
      key: await profileIdForLink(links[index]),
      name: nameFromLink(links[index], index + 1),
      link: links[index]
    });
  }
  return out;
}

async function applyProfiles() {
  if (!state.profiles.length) {
    state.ports = {};
    await saveState();
    await applyProxy();
    return { ok: true };
  }
  const result = await sendToHost("apply", { profiles: state.profiles }, 30000);
  if (!result.ok) {
    state.hostError = result.error || "Could not start Xray";
    state.ports = {};
    await saveState();
    return result;
  }
  state.ports = {};
  for (const profile of result.profiles || []) state.ports[profile.id] = profile.port;
  state.hostError = null;
  await saveState();
  await applyProxy();
  measureLatency().catch(() => {});
  return result;
}

async function refreshSubscriptions() {
  const urls = state.subscriptionUrls.filter(Boolean);
  if (!urls.length) {
    state.subscriptionError = "subscription URL is not set";
    return { ok: false, error: state.subscriptionError };
  }

  const byId = new Map();
  const errors = [];
  for (const url of urls) {
    try {
      for (const profile of await fetchProfiles(url)) {
        const id = profile.key || (await profileIdForLink(profile.name + Math.random()));
        if (!byId.has(id)) byId.set(id, { id, name: profile.name, outbound: profile.outbound, link: profile.link });
      }
    } catch (error) {
      errors.push(error.message || String(error));
    }
  }

  const profiles = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  if (!profiles.length) {
    state.subscriptionError = (errors.join("; ") || "subscription has no keys") + ". Check the link.";
    await saveState();
    return { ok: false, error: state.subscriptionError };
  }

  state.profiles = profiles;
  state.lastRefresh = Date.now();
  state.subscriptionError = errors.length ? errors.join("; ") : null;
  await saveState();
  return applyProfiles();
}

/* ------------------------------------------------------------------ ping --- */

let latencyRun = null;
function measureLatency() {
  if (latencyRun) return latencyRun;
  if (!state.profiles.length || !Object.keys(state.ports).length) return Promise.resolve(null);
  state.testing = true;
  latencyRun = (async () => {
    try {
      const result = await sendToHost("test", {}, 150000);
      if (!result.ok) return result;
      const latency = {};
      for (const item of result.results || []) {
        latency[item.id] = { ok: Boolean(item.ok), ms: item.ms || null, error: item.error || null, at: Date.now() };
      }
      state.latency = latency;
      await saveState();
      if (state.activeId === "auto") await applyProxy();
      return result;
    } finally {
      state.testing = false;
      latencyRun = null;
    }
  })();
  return latencyRun;
}

/* ------------------------------------------------------------- messaging --- */

function publicState() {
  return {
    profiles: state.profiles,
    ports: state.ports,
    activeId: state.activeId,
    latency: state.latency,
    hostError: state.hostError,
    subscriptionError: state.subscriptionError,
    subscriptionUrls: state.subscriptionUrls,
    lastRefresh: state.lastRefresh,
    testing: state.testing
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    switch (message.cmd) {
      case "getState":
        return { ok: true, ...publicState() };
      case "setActive":
        return { ok: true, ...(await setActive(message.profileId)) };
      case "saveSubscriptions":
        state.subscriptionUrls = (message.urls || []).filter(Boolean);
        await saveState();
        return { ok: true, ...publicState() };
      case "refresh":
        return { ...(await refreshSubscriptions()), ...publicState() };
      case "test":
        return { ...(await measureLatency()), ...publicState() };
      case "stop":
        await sendToHost("stop");
        state.ports = {};
        state.activeId = null;
        await saveState();
        await applyProxy();
        return { ok: true, ...publicState() };
      default:
        return { ok: false, error: `unknown command ${message.cmd}` };
    }
  })().then(sendResponse, (error) => sendResponse({ ok: false, error: error.message }));
  return true; // keep the message channel open for the async response
});

/* ------------------------------------------------------------------ boot --- */

(async () => {
  await loadState();
  if (state.profiles.length) {
    await applyProfiles();
  } else if (state.subscriptionUrls.length) {
    await refreshSubscriptions();
  } else {
    await applyProxy();
  }
})();
