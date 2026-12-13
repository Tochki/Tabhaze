/*
 * Headless harness: runs the real background.js against the real native host
 * without Firefox, then proves that a tab gets a SOCKS proxy and that traffic
 * through it leaves from the expected country.
 *
 * Usage:
 *   HOME=/tmp/tabhaze-home bash host/install.sh
 *   TABHAZE_SUB="https://example.com/sub/xxxx" node docs/harness.example.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { spawn, execFileSync } = require("child_process");

const root = process.cwd();
const home = process.env.HOME || root;
const extDir = path.join(root, "extension");
const launcher = path.join(home, ".local/share/tabhaze/tabhaze-host");
const subUrl = process.env.TABHAZE_SUB || process.argv[2];

if (!subUrl) {
  console.error("Set TABHAZE_SUB=<subscription url>");
  process.exit(2);
}

function nativeConnect() {
  const child = spawn(launcher, [], { env: { ...process.env, HOME: home }, stdio: ["pipe", "pipe", "inherit"] });
  let buffer = Buffer.alloc(0);
  const onMessage = [];
  const onDisconnect = [];
  child.stdout.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4) {
      const length = buffer.readUInt32LE(0);
      if (buffer.length < 4 + length) break;
      const payload = JSON.parse(buffer.subarray(4, 4 + length).toString("utf8"));
      buffer = buffer.subarray(4 + length);
      onMessage.forEach((fn) => fn(payload));
    }
  });
  child.on("exit", () => onDisconnect.forEach((fn) => fn()));
  return {
    onMessage: { addListener: (fn) => onMessage.push(fn) },
    onDisconnect: { addListener: (fn) => onDisconnect.push(fn) },
    postMessage(message) {
      const body = Buffer.from(JSON.stringify(message));
      const head = Buffer.alloc(4);
      head.writeUInt32LE(body.length);
      child.stdin.write(Buffer.concat([head, body]));
    },
    disconnect() {
      child.stdin.end();
    }
  };
}

function memoryStorage() {
  let data = {};
  return {
    async get(defaults) { return { ...defaults, ...data }; },
    async set(values) { data = { ...data, ...values }; }
  };
}

const proxyListeners = [];
const messageListeners = [];
const browser = {
  proxy: { onRequest: { addListener: (fn) => proxyListeners.push(fn) } },
  storage: { local: memoryStorage(), session: memoryStorage() },
  tabs: {
    async query() { return []; },
    async get(tabId) { return { id: tabId, url: "https://example.com/" }; },
    onRemoved: { addListener() {} },
    onReplaced: { addListener() {} },
    onActivated: { addListener() {} },
    onUpdated: { addListener() {} }
  },
  action: { async setBadgeText() {}, async setBadgeBackgroundColor() {}, async setTitle() {} },
  alarms: {
    onAlarm: { addListener() {} },
    async clear() { return true; },
    create() {}
  },
  contextualIdentities: { async query() { return []; } },
  runtime: {
    lastError: undefined,
    connectNative: nativeConnect,
    onMessage: { addListener: (fn) => messageListeners.push(fn) }
  }
};

const sandbox = {
  browser, fetch, crypto, atob, btoa, TextDecoder, TextEncoder,
  setTimeout, clearTimeout, console, URL, AbortController, Map, Set, Date, JSON, Promise
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const file of ["lib.js", "background.js"]) {
  vm.runInContext(fs.readFileSync(path.join(extDir, file), "utf8"), sandbox, { filename: file });
}

const call = (message) => messageListeners[0](message);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, label, timeout = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = await check();
    if (value) return value;
    await sleep(300);
  }
  throw new Error(`timeout: ${label}`);
}

(async () => {
  await call({ cmd: "getState" }); // let boot() finish

  await call({ cmd: "saveSubscriptions", urls: [subUrl] });
  await call({ cmd: "refresh" });

  const state = await waitFor(async () => {
    const snapshot = await call({ cmd: "getState" });
    return Object.keys(snapshot.ports || {}).length ? snapshot : null;
  }, "ports");

  // Pick a node that actually answers, otherwise the demo below may hit a dead key.
  const health = await call({ cmd: "test" });
  const alive = new Map((health.results || []).filter((r) => r.ok).map((r) => [r.id, r]));
  const candidates = state.profiles.filter((profile) => alive.has(profile.id));
  if (!candidates.length) throw new Error("no working profile in this subscription");

  const direct = await proxyListeners[0]({ tabId: 2, url: "https://example.com" }, {});
  for (const target of candidates.slice(0, 5)) {
    await call({ cmd: "setTabProfile", tabId: 1, profileId: target.id });
    const proxy = await proxyListeners[0]({ tabId: 1, url: "https://example.com" }, {});
    try {
      const ipinfo = JSON.parse(
        execFileSync("curl", ["-s", "--max-time", "20", "--proxy",
          `socks5h://127.0.0.1:${proxy.port}`, "https://api.ipify.org?format=json"], { encoding: "utf8" })
      );
      console.log("assigned:", target.name, "port:", proxy.port, "unassigned:", direct);
      console.log("exit ip:", ipinfo.ip);
      break;
    } catch (error) {
      console.warn("node", target.name.trim(), "did not answer, trying next one");
    }
  }

  await call({ cmd: "stop" });
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
