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
const rulePatternEl = document.getElementById("rulePattern");
const ruleTypeEl = document.getElementById("ruleType");
const ruleActionEl = document.getElementById("ruleAction");
const rulesTable = document.getElementById("rules");
const containerRows = document.getElementById("containerRows");
const containersUnavailable = document.getElementById("containersUnavailable");
const importJsonEl = document.getElementById("importJson");
const importNameEl = document.getElementById("importName");
const importStatusEl = document.getElementById("importStatus");
const xrayVersionEl = document.getElementById("xrayVersion");
const xrayStatusEl = document.getElementById("xrayStatus");
const updateXrayBtn = document.getElementById("updateXray");
const manualNodes = document.getElementById("manualNodes");
const refreshOnStartEl = document.getElementById("refreshOnStart");
const diagSelect = document.getElementById("diagProfile");
const diagResult = document.getElementById("diagResult");
const copyReportBtn = document.getElementById("copyReport");
let lastReport = "";

let state = null;
const call = (message) => browser.runtime.sendMessage(message);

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
  if (diagSelect) {
    const previous = diagSelect.value;
    diagSelect.textContent = "";
    for (const profile of state.profiles || []) {
      if (!(state.ports || {})[profile.id]) continue;
      const option = document.createElement("option");
      option.value = profile.id;
      option.textContent = profile.name;
      diagSelect.append(option);
    }
    if (previous && state.ports?.[previous]) diagSelect.value = previous;
  }
  if (intervalEl) intervalEl.value = state.autoRefresh || "off";
  if (refreshOnStartEl) refreshOnStartEl.checked = state.refreshOnStart !== false;
  renderRules();
  renderManualProfiles();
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
  if (ping && ping.ok && ping.xray && xrayVersionEl) {
    xrayVersionEl.textContent = ping.xray.split(" (")[0];
  }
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

document.getElementById("checkXray").addEventListener("click", async () => {
  xrayStatusEl.textContent = i18n("checking");
  const result = await call({ cmd: "xrayCheck" });
  if (!result.ok) {
    xrayStatusEl.textContent = result.error || i18n("xrayUpdateFailed");
    return;
  }
  if (result.update_available) {
    xrayStatusEl.textContent = i18n("xrayUpdateAvailable", [result.latest, String(result.current).split(" (")[0]]);
    updateXrayBtn.disabled = false;
  } else {
    xrayStatusEl.textContent = i18n("xrayUpToDate");
    updateXrayBtn.disabled = true;
  }
});

updateXrayBtn.addEventListener("click", async () => {
  if (!window.confirm(i18n("xrayUpdateConfirm"))) return;
  updateXrayBtn.disabled = true;
  xrayStatusEl.textContent = i18n("xrayUpdating");
  const result = await call({ cmd: "xrayUpdate" });
  if (result.ok) {
    xrayStatusEl.textContent = i18n("xrayUpdated", [String(result.latest || "")]);
    await call({ cmd: "apply" });
  } else {
    xrayStatusEl.textContent = result.error || i18n("xrayUpdateFailed");
  }
});

document.getElementById("importFile").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  importJsonEl.value = await file.text();
});

document.getElementById("importButton").addEventListener("click", async () => {
  const raw = importJsonEl.value.trim();
  if (!raw) return;
  importStatusEl.textContent = i18n("checking");
  importStatusEl.classList.remove("error");
  const result = await call({
    cmd: "importJson",
    raw,
    name: importNameEl.value.trim()
  });
  applyState(result);
  if (!result.ok) {
    importStatusEl.textContent = result.error || i18n("importFailed");
    importStatusEl.classList.add("error");
    return;
  }
  importStatusEl.classList.remove("error");
  let text = i18n("importedCount", [String(result.imported || 0)]);
  if (result.warnings && result.warnings.length) {
    text += " · " + i18n("importWarnings", [result.warnings.join("; ")]);
  }
  importStatusEl.textContent = text;
  importJsonEl.value = "";
  importNameEl.value = "";
});

document.getElementById("addRule").addEventListener("click", async () => {
  const pattern = rulePatternEl.value.trim();
  if (!pattern) return;
  const value = ruleActionEl.value;
  const [action, profileId] = value.startsWith("profile:")
    ? ["profile", value.slice("profile:".length)]
    : [value, undefined];
  const result = await call({
    cmd: "addDomainRule",
    pattern,
    type: ruleTypeEl.value,
    action,
    profileId
  });
  applyState(result);
  rulePatternEl.value = "";
});

document.getElementById("diagnose").addEventListener("click", async () => {
  const profileId = diagSelect.value;
  const profile = (state.profiles || []).find((item) => item.id === profileId);
  const port = (state.ports || {})[profileId];
  if (!port) {
    diagResult.textContent = i18n("diagNoNodes");
    diagResult.classList.remove("hidden");
    return;
  }
  diagResult.textContent = i18n("checking");
  diagResult.classList.remove("hidden");
  const result = await browser.runtime.sendMessage({ cmd: "diagnose", port });
  const yes = i18n("diagYes");
  const no = i18n("diagNo");
  const lines = [
    `${i18n("tableNode")}: ${profile ? profile.name : profileId}`,
    `${i18n("diagPort")}: ${port} (${result.port_open ? i18n("diagPortOpen") : i18n("diagPortClosed")})`,
    `${i18n("diagExitIp")}: ${result.exit_ip || "—"}`,
    `${i18n("diagHttp")}: ${result.http_ok ? yes : no}`,
    `IPv4: ${result.ipv4_ok ? yes : no}`,
    `IPv6: ${result.ipv6_ok ? yes : no}`,
    `${i18n("diagLatency")}: ${result.latency_ms ? result.latency_ms + " ms" : "—"}`
  ];
  if (result.error) lines.push(`${i18n("diagError")}: ${result.error}`);
  lastReport = lines.join("\n");
  diagResult.textContent = lastReport;
});

copyReportBtn.addEventListener("click", async () => {
  if (!lastReport) return;
  try {
    await navigator.clipboard.writeText(lastReport);
    setStatus(i18n("reportCopied"));
  } catch (_) {
    setStatus(lastReport);
  }
});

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

function ruleActionLabel(rule) {
  if (rule.action === "direct") return i18n("ruleDirect");
  if (rule.action === "block") return i18n("ruleBlock");
  if (rule.action === "fastest") return i18n("ruleFastest");
  const profile = (state.profiles || []).find((item) => item.id === rule.profileId);
  return profile ? profile.name : rule.profileId;
}

const CONTAINER_COLORS = {
  blue: "#37adff",
  turquoise: "#00c79a",
  green: "#51cd00",
  yellow: "#ffcb00",
  orange: "#ff9f00",
  red: "#ff613d",
  pink: "#ff4bda",
  purple: "#af51f5",
  toolbar: "#7c7c7d"
};

function containerValueLabel(value) {
  if (!value) return i18n("containerInherit");
  if (value === "direct") return i18n("ruleDirect");
  if (value === "block") return i18n("ruleBlock");
  if (value === "fastest") return i18n("ruleFastest");
  const profile = (state.profiles || []).find((item) => item.id === value);
  return profile ? profile.name : value;
}

async function renderContainers() {
  if (!containerRows) return;
  let containers = [];
  if (browser.contextualIdentities && browser.contextualIdentities.query) {
    try {
      containers = await browser.contextualIdentities.query({});
    } catch (_) {
      containers = [];
    }
  }
  containersUnavailable.classList.toggle("hidden", containers.length > 0);

  const rows = [
    { cookieStoreId: "firefox-default", name: i18n("containerDefault"), color: "toolbar" },
    ...containers
  ];

  containerRows.textContent = "";
  for (const container of rows) {
    const tr = document.createElement("tr");
    tr.className = "container-row";

    const nameCell = document.createElement("td");
    const dot = document.createElement("span");
    dot.className = "container-dot";
    dot.style.background = CONTAINER_COLORS[container.color] || CONTAINER_COLORS.toolbar;
    nameCell.append(dot, document.createTextNode(container.name));

    const selectCell = document.createElement("td");
    const select = document.createElement("select");
    select.className = "lang-select";
    const addOption = (value, label) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    };
    addOption("", i18n("containerInherit"));
    addOption("direct", i18n("ruleDirect"));
    addOption("block", i18n("ruleBlock"));
    addOption("fastest", i18n("ruleFastest"));
    for (const profile of state.profiles || []) addOption(profile.id, profile.name);

    const current = (state.containerProfiles || {})[container.cookieStoreId] || "";
    select.value = current;
    select.addEventListener("change", async () => {
      applyState(
        await call({
          cmd: "setContainerProfile",
          cookieStoreId: container.cookieStoreId,
          value: select.value
        })
      );
    });
    selectCell.append(select);

    tr.append(nameCell, selectCell);
    containerRows.append(tr);
  }
}

function renderManualProfiles() {
  if (!manualNodes) return;
  const items = state.manualProfiles || [];
  const body = manualNodes.querySelector("tbody");
  body.textContent = "";
  manualNodes.classList.toggle("hidden", items.length === 0);
  for (const profile of items) {
    const tr = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = profile.name;
    const remove = document.createElement("td");
    const button = document.createElement("button");
    button.className = "rules-delete";
    button.textContent = "✕";
    button.addEventListener("click", async () => {
      applyState(await call({ cmd: "deleteManualProfile", id: profile.id }));
    });
    remove.append(button);
    tr.append(name, remove);
    body.append(tr);
  }
}

function renderRules() {
  if (!ruleActionEl) return;
  const previous = ruleActionEl.value;
  ruleActionEl.textContent = "";
  const add = (value, label) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    ruleActionEl.append(option);
  };
  add("direct", i18n("ruleDirect"));
  add("block", i18n("ruleBlock"));
  add("fastest", i18n("ruleFastest"));
  for (const profile of state.profiles || []) {
    add(`profile:${profile.id}`, profile.name);
  }
  if (previous && [...ruleActionEl.options].some((option) => option.value === previous)) {
    ruleActionEl.value = previous;
  }

  const rules = state.domainRules || [];
  const body = rulesTable.querySelector("tbody");
  body.textContent = "";
  rulesTable.classList.toggle("hidden", rules.length === 0);
  for (const rule of rules) {
    const tr = document.createElement("tr");
    const pattern = document.createElement("td");
    pattern.textContent = `${rule.pattern} (${rule.type})`;
    const action = document.createElement("td");
    action.textContent = ruleActionLabel(rule);
    const remove = document.createElement("td");
    const button = document.createElement("button");
    button.className = "rules-delete";
    button.textContent = "✕";
    button.addEventListener("click", async () => {
      applyState(await call({ cmd: "deleteDomainRule", id: rule.id }));
    });
    remove.append(button);
    tr.append(pattern, action, remove);
    body.append(tr);
  }
}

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
