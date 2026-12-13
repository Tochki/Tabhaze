/*
 * Runs extension-chrome/background.js without Chrome: stubs the chrome.* APIs,
 * spawns the real native host and checks that a country switch sets the proxy.
 *
 *   TABHAZE_SUB="https://example.com/sub/xxxx" node docs/harness.chrome.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { spawn, execFileSync } = require("child_process");

const root = process.cwd();
const extDir = path.join(root, "extension-chrome");
const launcher = path.join(process.env.HOME || root, ".local/share/tabhaze/tabhaze-host");
const subUrl = process.env.TABHAZE_SUB;

function nativeConnect() {
  const child = spawn(launcher, [], { stdio: ["pipe", "pipe", "inherit"] });
  let buffer = Buffer.alloc(0);
  const messages = [];
  const disconnects = [];
  child.stdout.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4) {
      const length = buffer.readUInt32LE(0);
      if (buffer.length < 4 + length) break;
      const payload = JSON.parse(buffer.subarray(4, 4 + length).toString("utf8"));
      buffer = buffer.subarray(4 + length);
      messages.forEach((fn) => fn(payload));
    }
  });
  child.on("exit", () => disconnects.forEach((fn) => fn()));
  return {
    onMessage: { addListener: (fn) => messages.push(fn), removeListener: () => {} },
    onDisconnect: { addListener: (fn) => disconnects.push(fn), removeListener: () => {} },
    postMessage(message) {
      const body = Buffer.from(JSON.stringify(message));
      const head = Buffer.alloc(4);
      head.writeUInt32LE(body.length);
      child.stdin.write(Buffer.concat([head, body]));
    },
    disconnect() { child.stdin.end(); }
  };
}

function callbackApi(impl) {
  return (...args) => {
    const callback = typeof args[args.length - 1] === "function" ? args.pop() : null;
    const result = impl(...args);
    if (callback) setImmediate(() => callback(result));
    return undefined;
  };
}

let storage = {};
const proxyChanges = [];
const messageListeners = [];

const chrome = {
  runtime: {
    lastError: undefined,
    connectNative: nativeConnect,
    onMessage: { addListener: (fn) => messageListeners.push(fn) }
  },
  storage: {
    local: {
      get: callbackApi((defaults) => ({ ...defaults, ...storage })),
      set: callbackApi((values) => { storage = { ...storage, ...values }; })
    }
  },
  proxy: {
    settings: {
      set: callbackApi((details) => { proxyChanges.push(details.value); })
    }
  },
  action: {
    setBadgeText: callbackApi(() => {}),
    setBadgeBackgroundColor: callbackApi(() => {})
  }
};

const sandbox = {
  chrome, fetch, console, setTimeout, clearTimeout, setImmediate,
  TextDecoder, TextEncoder, crypto, atob, btoa, URL, Map, Set, JSON, Promise, Date, Math, String, Boolean, Array, Object
};
sandbox.globalThis = sandbox;
sandbox.importScripts = (...files) => {
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(extDir, file), "utf8"), sandbox, { filename: file });
  }
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(extDir, "background.js"), "utf8"), sandbox, { filename: "background.js" });

const send = (message) => new Promise((resolve) => {
  messageListeners[0](message, {}, resolve);
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  if (!subUrl) throw new Error("Set TABHAZE_SUB");
  await sleep(200);
  await send({ cmd: "saveSubscriptions", urls: [subUrl] });
  const refreshed = await send({ cmd: "refresh" });
  console.log("profiles:", refreshed.profiles.length, "ports:", Object.keys(refreshed.ports).length);

  const target = refreshed.profiles.find((profile) => refreshed.ports[profile.id]);
  const switched = await send({ cmd: "setActive", profileId: target.id });
  console.log("active:", switched.activeId, "badge proxy:", JSON.stringify(proxyChanges.at(-1)));

  const test = await send({ cmd: "test" });
  const alive = Object.values(test.latency || {}).filter((item) => item.ok).length;
  console.log("alive:", alive, "of", refreshed.profiles.length);

  const auto = await send({ cmd: "setActive", profileId: "auto" });
  const autoProxy = proxyChanges.at(-1);
  console.log("auto:", auto.activeId, "proxy:", JSON.stringify(autoProxy));

  const direct = await send({ cmd: "setActive", profileId: null });
  console.log("direct:", JSON.stringify(proxyChanges.at(-1)), "activeId:", direct.activeId);

  await send({ cmd: "stop" });
  console.log("done");
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
