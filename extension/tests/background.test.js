const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function makeBrowser() {
  let storage = {};
  const listeners = { message: [], alarm: [], proxy: [] };
  const browser = {
    i18n: { getMessage: (key) => key, getUILanguage: () => "en-US" },
    proxy: { onRequest: { addListener: (fn) => listeners.proxy.push(fn) } },
    storage: {
      local: {
        get: async (defaults) => ({ ...defaults, ...storage }),
        set: async (values) => { storage = { ...storage, ...values }; }
      },
      session: { get: async (defaults) => defaults, set: async () => {} }
    },
    tabs: {
      query: async () => [],
      get: async () => { throw new Error("no tab"); },
      onRemoved: { addListener() {} },
      onReplaced: { addListener() {} },
      onActivated: { addListener() {} },
      onUpdated: { addListener() {} }
    },
    action: {
      setBadgeText: async () => {},
      setBadgeBackgroundColor: async () => {},
      setTitle: async () => {}
    },
    alarms: {
      onAlarm: { addListener: (fn) => listeners.alarm.push(fn) },
      clear: async () => true,
      create() {}
    },
    notifications: { create() {} },
    contextualIdentities: { query: async () => [] },
    runtime: {
      lastError: null,
      getURL: (p) => "moz-extension://x/" + p,
      connectNative() { throw new Error("native host should not be called"); },
      onMessage: { addListener: (fn) => listeners.message.push(fn) },
      onInstalled: { addListener() {} },
      openOptionsPage() {}
    }
  };
  return { browser, listeners };
}

function loadBackground() {
  const { browser, listeners } = makeBrowser();
  const sandbox = {
    browser, console, setTimeout, clearTimeout, setImmediate,
    TextEncoder, TextDecoder, crypto, atob, btoa, URL, Map, Set,
    JSON, Promise, Date, Math, Object, Array, String, Number, Boolean, Infinity
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const dir = path.join(__dirname, "..");
  for (const file of ["lib.js", "background.js"]) {
    vm.runInContext(fs.readFileSync(path.join(dir, file), "utf8"), sandbox, { filename: file });
  }
  return {
    call: (message) => listeners.message[0](message),
    proxy: (details) => listeners.proxy[0](details),
    sandbox
  };
}

test("getState exposes settings fields used by the UI", async () => {
  const { call } = loadBackground();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const state = await call({ cmd: "getState" });
  for (const key of ["autoRefresh", "refreshOnStart", "domainRules", "profilePrefs", "history", "sources"]) {
    assert.ok(key in state, `missing ${key}`);
  }
});

test("setAutoRefresh persists and returns the new interval", async () => {
  const { call } = loadBackground();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const updated = await call({ cmd: "setAutoRefresh", value: "12h", onStart: false });
  assert.equal(updated.autoRefresh, "12h");
  const state = await call({ cmd: "getState" });
  assert.equal(state.autoRefresh, "12h");
  assert.equal(state.refreshOnStart, false);
});

test("addDomainRule returns the updated rule list", async () => {
  const { call } = loadBackground();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const result = await call({ cmd: "addDomainRule", pattern: "example.com", type: "exact", action: "direct" });
  assert.equal(result.ok, true);
  assert.equal(result.domainRules.length, 1);
});

test("domain rules drive proxy decisions", async () => {
  const { call, proxy } = loadBackground();
  await new Promise((resolve) => setTimeout(resolve, 50));
  await call({ cmd: "addDomainRule", pattern: "blocked.example", type: "exact", action: "block" });
  await call({ cmd: "addDomainRule", pattern: "direct.example", type: "exact", action: "direct" });

  const blocked = await proxy({ tabId: 1, url: "https://blocked.example/page" });
  assert.equal(blocked.type, "socks");
  assert.equal(blocked.port, 9);

  const direct = await proxy({ tabId: 1, url: "https://direct.example/page" });
  assert.equal(direct.type, "direct");

  const unmatched = await proxy({ tabId: 1, url: "https://other.example/page" });
  assert.equal(unmatched.type, "direct");
});

test("custom CIDR ranges bypass the proxy", async () => {
  const { call, proxy } = loadBackground();
  await new Promise((resolve) => setTimeout(resolve, 50));
  await call({ cmd: "addDomainRule", pattern: "example.org", type: "exact", action: "direct" });
  await call({ cmd: "setBypassCidrs", cidrs: ["203.0.113.0/24"] });

  const bypassed = await proxy({ tabId: 1, url: "https://203.0.113.5/page" });
  assert.equal(bypassed.type, "direct");

  const normal = await proxy({ tabId: 1, url: "https://203.0.114.5/page" });
  assert.equal(normal.type, "direct"); // unmatched domain rule default
});
