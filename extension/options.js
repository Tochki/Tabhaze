const urlsEl = document.getElementById("urls");
const statusEl = document.getElementById("status");
const testBtn = document.getElementById("test");
const testStatusEl = document.getElementById("testStatus");
const nodesEl = document.getElementById("nodes");
const nodesBody = nodesEl.querySelector("tbody");
const pingBtn = document.getElementById("ping");
const pingStatusEl = document.getElementById("pingStatus");
const detailsEl = document.getElementById("details");
const setupEl = document.getElementById("setup");
const setupCmdEl = document.getElementById("setupCmd");
const setupStatusEl = document.getElementById("setupStatus");
const protectionEl = document.getElementById("protection");
const intervalEl = document.getElementById("refreshInterval");
const refreshOnStartEl = document.getElementById("refreshOnStart");

let state = null;

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function applyState(next) {
  if (!next) return;
  state = { ...state, ...next };
  urlsEl.value = (state.subscriptionUrls || []).join("\n");
  const running = state.running;
  const nodes = Object.keys(state.ports || {}).length;
  if (state.hostError) {
    setStatus(state.hostError, true);
  } else if (state.subscriptionError) {
    setStatus(state.subscriptionError, true);
  } else {
    setStatus(
      state.lastRefresh
        ? i18n("statusSummary", [
            String(state.profiles.length),
            String(nodes),
            new Date(state.lastRefresh).toLocaleString()
          ])
        : i18n("statusNever")
    );
  }
  if (state.latency && Object.keys(state.latency).length) renderLatency();
  renderProtection();
  if (intervalEl) intervalEl.value = state.autoRefresh || "off";
  if (refreshOnStartEl) refreshOnStartEl.checked = state.refreshOnStart !== false;
}

function isWindows() {
  return /Windows/i.test(navigator.userAgent);
}

function setupCommand() {
  return isWindows() ? "python install.py" : "python3 install.py";
}

function showSetup(visible) {
  setupEl.classList.toggle("hidden", !visible);
  setupCmdEl.textContent = setupCommand();
}

async function init() {
  const { preference } = await setupI18n();
  fillLanguageSelect(document.getElementById("lang"), preference);
  localizeDocument();
  document.title = i18n("optionsTitle");
  state = await browser.runtime.sendMessage({ cmd: "getState" });
  applyState(state);
  const ping = await browser.runtime.sendMessage({ cmd: "ping" });
  showSetup(!ping || ping.ok === false || !ping.xray);
}

async function saveRefreshSettings() {
  applyState(
    await browser.runtime.sendMessage({
      cmd: "setAutoRefresh",
      value: intervalEl.value,
      onStart: refreshOnStartEl.checked
    })
  );
  setStatus(i18n("settingsSaved"));
}

intervalEl?.addEventListener("change", saveRefreshSettings);
refreshOnStartEl?.addEventListener("change", saveRefreshSettings);

document.getElementById("setupCopy").addEventListener("click", async () => {
  const text = setupCommand();
  try {
    await navigator.clipboard.writeText(text);
    setupStatusEl.textContent = i18n("copied");
  } catch (_) {
    setupStatusEl.textContent = text;
  }
});

document.getElementById("setupRetry").addEventListener("click", async () => {
  setupStatusEl.textContent = i18n("checking");
  const ping = await browser.runtime.sendMessage({ cmd: "ping" });
  if (ping && ping.ok && ping.xray) {
    setupStatusEl.textContent = i18n("helperOnline");
    showSetup(false);
    const applied = await browser.runtime.sendMessage({ cmd: "apply" });
    applyState(applied);
  } else {
    setupStatusEl.textContent = i18n("helperOffline");
  }
});

document.getElementById("save").addEventListener("click", async () => {
  const urls = urlsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  applyState(await browser.runtime.sendMessage({ cmd: "saveSubscriptions", urls }));
  setStatus(i18n("saved"));
});

document.getElementById("refresh").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = i18n("refreshBusy");
  try {
    const urls = urlsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    await browser.runtime.sendMessage({ cmd: "saveSubscriptions", urls });
    applyState(await browser.runtime.sendMessage({ cmd: "refresh" }));
  } finally {
    button.disabled = false;
    button.textContent = i18n("refreshApply");
  }
});

testBtn.addEventListener("click", async () => {
  testBtn.disabled = true;
  testStatusEl.textContent = "Проверяю узлы, это может занять до минуты…";
  try {
    const result = await browser.runtime.sendMessage({ cmd: "test" });
    applyState(result);
    if (!result.ok) {
      testStatusEl.textContent = result.error || i18n("pingFailed");
      return;
    }
    renderLatency();
    const alive = Object.values(result.latency || {}).filter((item) => item.ok).length;
    testStatusEl.textContent = `Отвечают ${alive} из ${(result.results || []).length}`;
  } finally {
    testBtn.disabled = false;
  }
});

function renderProtection() {
  if (!protectionEl) return;
  const protection = state.protection || "stopped";
  const key =
    protection === "protected"
      ? "protectionProtected"
      : protection === "degraded"
        ? "protectionDegraded"
        : "protectionStopped";
  protectionEl.textContent = i18n(key);
  protectionEl.className = `hint ${protection === "protected" ? "" : "error"}`;
}

function renderLatency() {
  const latency = state.latency || {};
  const entries = state.profiles.map((profile) => ({ profile, latency: latency[profile.id] }));
  if (!entries.some((entry) => entry.latency)) return;

  entries.sort((a, b) => {
    const rank = (entry) => (!entry.latency ? 1 : entry.latency.ok ? 0 : 2);
    return rank(a) - rank(b) || (a.latency?.ms || 0) - (b.latency?.ms || 0);
  });

  nodesBody.textContent = "";
  for (const { profile, latency: item } of entries) {
    const tr = document.createElement("tr");

    const name = document.createElement("td");
    name.textContent = profile.name;

    const ping = document.createElement("td");
    ping.className = item && item.ok ? "ok" : item ? "bad" : "";
    ping.textContent = item && item.ok ? `${item.ms} мс` : "—";

    const status = document.createElement("td");
    status.className = item && item.ok ? "ok" : item ? "bad" : "";
    status.textContent = !item ? i18n("notTested") : item.ok ? i18n("works") : item.error || i18n("notResponding");

    tr.append(name, ping, status);
    nodesBody.append(tr);
  }
  nodesEl.classList.remove("hidden");
}

pingBtn.addEventListener("click", async () => {
  pingBtn.disabled = true;
  pingStatusEl.textContent = i18n("checking");
  try {
    const result = await browser.runtime.sendMessage({ cmd: "ping" });
    if (result.ok) {
      pingStatusEl.textContent = "Хелпер на связи";
      detailsEl.textContent = `Xray: ${result.xray || "неизвестно"}\nПортов: ${Object.keys(result.ports || {}).length}`;
    } else {
      pingStatusEl.textContent = "Хелпер не отвечает";
      detailsEl.textContent =
        (result.error || "") +
        "\n\nУстановка:\n  bash host/install.sh\nЗатем перезагрузите расширение в about:debugging.";
    }
    detailsEl.classList.remove("hidden");
  } finally {
    pingBtn.disabled = false;
  }
});

document.getElementById("stop").addEventListener("click", async () => {
  const result = await browser.runtime.sendMessage({ cmd: "stop" });
  applyState(result);
  setStatus(i18n("stopped"));
});

init();
