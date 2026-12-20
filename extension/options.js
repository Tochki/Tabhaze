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
const setupLeadEl = document.getElementById("setupLead");
const setupHintEl = document.getElementById("setupHint");
const setupStatusEl = document.getElementById("setupStatus");
const protectionEl = document.getElementById("protection");
const intervalEl = document.getElementById("refreshInterval");
const refreshOnStartEl = document.getElementById("refreshOnStart");
const rulePatternEl = document.getElementById("rulePattern");
const ruleTypeEl = document.getElementById("ruleType");
const ruleActionEl = document.getElementById("ruleAction");
const rulesTable = document.getElementById("rules");
const manualNodes = document.getElementById("manualNodes");
const importJsonEl = document.getElementById("importJson");
const importNameEl = document.getElementById("importName");
const importStatusEl = document.getElementById("importStatus");
const keyInputEl = document.getElementById("keyInput");
const keyStatusEl = document.getElementById("keyStatus");
const xrayVersionEl = document.getElementById("xrayVersion");
const xrayStatusEl = document.getElementById("xrayStatus");
const updateXrayBtn = document.getElementById("updateXray");
const diagSelect = document.getElementById("diagProfile");
const diagResult = document.getElementById("diagResult");
const copyReportBtn = document.getElementById("copyReport");
const includeKeysEl = document.getElementById("includeKeys");
const backupStatusEl = document.getElementById("backupStatus");
const notifyErrorsEl = document.getElementById("notifyErrors");
const notifyRefreshEl = document.getElementById("notifyRefresh");
const autostartEl = document.getElementById("autostart");
const autostartStatusEl = document.getElementById("autostartStatus");
const themeModeEl = document.getElementById("themeMode");
const themeAccentEl = document.getElementById("themeAccent");

let state = null;
let lastReport = "";
const tabs = [...document.querySelectorAll(".tab")];
const panels = [...document.querySelectorAll(".tab-panel")];

function selectTab(name, persist = true) {
  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === name));
  panels.forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === name));
  if (persist) browser.storage.local.set({ optionsTab: name }).catch(() => {});
}

tabs.forEach((tab) => tab.addEventListener("click", () => selectTab(tab.dataset.tab)));
const call = (message) => browser.runtime.sendMessage(message);

function i18nText(key, substitutions) {
  return typeof i18n === "function" ? i18n(key, substitutions) : key;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function applyState(next) {
  if (!next) return;
  state = { ...(state || {}), ...next };

  const nodes = Object.keys(state.ports || {}).length;
  if (state.hostError) setStatus(state.hostError, true);
  else if (state.subscriptionError) setStatus(state.subscriptionError, true);
  else {
    setStatus(
      state.lastRefresh
        ? i18nText("statusSummary", [
            String((state.profiles || []).length),
            String(nodes),
            new Date(state.lastRefresh).toLocaleString()
          ])
        : i18nText("statusNever")
    );
  }

  if (intervalEl) intervalEl.value = state.autoRefresh || "off";
  if (refreshOnStartEl) refreshOnStartEl.checked = state.refreshOnStart !== false;
  if (notifyErrorsEl) notifyErrorsEl.checked = state.notifyErrors !== false;
  if (notifyRefreshEl) notifyRefreshEl.checked = state.notifyRefresh !== false;
  if (bypassLanEl) bypassLanEl.checked = state.bypassLan !== false;
  if (bypassCidrsEl) bypassCidrsEl.value = (state.bypassCidrs || []).join("\n");
  renderSources();

  renderProtection();
  renderNodes();
  renderRules();
  renderManualProfiles();
  renderDiagProfiles();
  renderConsole();
}

function renderConsole() {
  const output = document.getElementById("consoleLog");
  if (!output) return;
  const entries = state.logs || [];
  output.textContent = entries.length
    ? entries
        .map((entry) => {
          const time = new Date(entry.at || Date.now()).toLocaleTimeString();
          return `[${time}] ${String(entry.level || "info").toUpperCase().padEnd(5)} ${entry.message}`;
        })
        .join("\n")
    : i18nText("consoleEmpty");
  output.scrollTop = output.scrollHeight;
}

document.getElementById("info").addEventListener("click", () => call({ cmd: "openGuide" }));

document.getElementById("clearConsole").addEventListener("click", async () => {
  applyState(await call({ cmd: "clearLogs" }));
});

document.getElementById("copyConsole").addEventListener("click", async () => {
  const text = document.getElementById("consoleLog").textContent || "";
  try {
    await navigator.clipboard.writeText(text);
    setStatus(i18nText("consoleCopied"));
  } catch (_) {
    setStatus(text.slice(0, 120));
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
  protectionEl.textContent = i18nText(key);
  protectionEl.className = `hint ${protection === "protected" ? "" : "error"}`;
}

function nodeStatsText(profile) {
  const stats = historyStats((state.history || {})[profile.id]);
  if (!stats) return i18nText("historyEmpty");
  const range = stats.min == null ? "—" : `${stats.min}/${stats.avg}/${stats.max}`;
  return `${stats.successRate}% · ${range} ms (${stats.checks})`;
}

async function setPref(profileId, patch) {
  applyState(await call({ cmd: "setProfilePref", id: profileId, patch }));
}

function renderNodes() {
  const latency = state.latency || {};
  const prefs = state.profilePrefs || {};
  const entries = (state.profiles || []).map((profile) => ({
    profile,
    latency: latency[profile.id],
    favorite: isFavorite(profile, prefs),
    hidden: isHidden(profile, prefs),
    disabled: isDisabled(profile, prefs)
  }));

  nodesBody.textContent = "";
  nodesEl.classList.toggle("hidden", entries.length === 0);
  if (!entries.length) return;

  entries.sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    const rank = (entry) => (!entry.latency ? 1 : entry.latency.ok ? 0 : 2);
    return rank(a) - rank(b) || (a.latency?.ms || 0) - (b.latency?.ms || 0);
  });

  for (const entry of entries) {
    const { profile, latency: item } = entry;
    const tr = document.createElement("tr");
    if (entry.hidden) tr.className = "node-hidden";

    const name = document.createElement("td");
    name.textContent = `${entry.favorite ? "★ " : ""}${displayName(profile, prefs)}${
      entry.disabled ? " ⏸" : ""
    }`;

    const ping = document.createElement("td");
    ping.className = item && item.ok ? "ok" : item ? "bad" : "";
    ping.textContent = item && item.ok ? `${item.ms} мс` : "—";

    const status = document.createElement("td");
    status.className = item && item.ok ? "ok" : item ? "bad" : "";
    status.textContent = entry.disabled
      ? i18nText("disable")
      : !item
        ? i18nText("notTested")
        : item.ok
          ? i18nText("works")
          : item.error || i18nText("notResponding");

    const history = document.createElement("td");
    history.textContent = nodeStatsText(profile);

    const actions = document.createElement("td");
    const wrap = document.createElement("div");
    wrap.className = "node-actions";
    const actionButton = (label, title, handler, active = false) => {
      const element = document.createElement("button");
      element.textContent = label;
      element.title = title;
      if (active) element.classList.add("active");
      element.addEventListener("click", handler);
      return element;
    };
    wrap.append(
      actionButton("★", i18nText("favorite"), () => setPref(profile.id, { favorite: !entry.favorite }), entry.favorite),
      actionButton(entry.hidden ? "👁" : "🚫", entry.hidden ? i18nText("show") : i18nText("hide"), () =>
        setPref(profile.id, { hidden: !entry.hidden })
      ),
      actionButton("⏸", entry.disabled ? i18nText("enable") : i18nText("disable"), () =>
        setPref(profile.id, { disabled: !entry.disabled })
      ),
      actionButton("✎", i18nText("rename"), () => {
        const next = window.prompt(i18nText("renamePrompt"), prefs[profile.id]?.customName || "");
        if (next === null) return;
        setPref(profile.id, { customName: next.trim() || null });
      })
    );
    actions.append(wrap);

    tr.append(name, ping, status, history, actions);
    nodesBody.append(tr);
  }
}

function renderRules() {
  if (!ruleActionEl) return;
  const previous = ruleActionEl.value;
  ruleActionEl.textContent = "";
  const addOption = (value, label) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    ruleActionEl.append(option);
  };
  addOption("direct", i18nText("ruleDirect"));
  addOption("block", i18nText("ruleBlock"));
  addOption("fastest", i18nText("ruleFastest"));
  for (const profile of state.profiles || []) addOption(`profile:${profile.id}`, displayName(profile, state.profilePrefs || {}));
  if (previous && [...ruleActionEl.options].some((option) => option.value === previous)) {
    ruleActionEl.value = previous;
  }

  const body = rulesTable.querySelector("tbody");
  body.textContent = "";
  const rules = state.domainRules || [];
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

function ruleActionLabel(rule) {
  if (rule.action === "direct") return i18nText("ruleDirect");
  if (rule.action === "block") return i18nText("ruleBlock");
  if (rule.action === "fastest") return i18nText("ruleFastest");
  const profile = (state.profiles || []).find((item) => item.id === rule.profileId);
  return profile ? displayName(profile, state.profilePrefs || {}) : rule.profileId;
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

function renderDiagProfiles() {
  if (!diagSelect) return;
  const previous = diagSelect.value;
  diagSelect.textContent = "";
  for (const profile of state.profiles || []) {
    if (!(state.ports || {})[profile.id]) continue;
    const option = document.createElement("option");
    option.value = profile.id;
    option.textContent = displayName(profile, state.profilePrefs || {});
    diagSelect.append(option);
  }
  if (previous && state.ports?.[previous]) diagSelect.value = previous;
}

async function saveRefreshSettings() {
  applyState(
    await call({
      cmd: "setAutoRefresh",
      value: intervalEl.value,
      onStart: refreshOnStartEl.checked
    })
  );
  setStatus(i18nText("settingsSaved"));
}

intervalEl.addEventListener("change", saveRefreshSettings);
refreshOnStartEl.addEventListener("change", saveRefreshSettings);

const sourceRows = document.getElementById("sourceRows");
const bypassLanEl = document.getElementById("bypassLan");
const bypassCidrsEl = document.getElementById("bypassCidrs");
const cidrStatusEl = document.getElementById("cidrStatus");
let draftSources = [];

function renderSourceStatus(source) {
  const status = (state.sourceStatus || {})[source.id];
  if (!status) return "";
  if (status.ok) return i18nText("sourceOk", [String(status.count || 0)]);
  return `${i18nText("sourceFailed")}: ${status.error || ""}`.slice(0, 80);
}

function renderSources() {
  if (!sourceRows) return;
  draftSources = (state.sources || []).map((source) => ({ ...source }));
  if (!draftSources.length) {
    draftSources = [{ id: "", url: "", name: "", enabled: true, priority: 0 }];
  }
  sourceRows.textContent = "";
  draftSources.forEach((source, index) => {
    const tr = document.createElement("tr");

    const urlCell = document.createElement("td");
    const urlInput = document.createElement("input");
    urlInput.className = "rule-input";
    urlInput.style.width = "100%";
    urlInput.value = source.url || "";
    urlInput.placeholder = "https://…";
    urlInput.addEventListener("input", () => (source.url = urlInput.value));
    urlCell.append(urlInput);

    const nameCell = document.createElement("td");
    const nameInput = document.createElement("input");
    nameInput.className = "rule-input";
    nameInput.style.width = "100%";
    nameInput.value = source.name || "";
    nameInput.addEventListener("input", () => (source.name = nameInput.value));
    nameCell.append(nameInput);

    const priorityCell = document.createElement("td");
    const priorityInput = document.createElement("input");
    priorityInput.className = "rule-input";
    priorityInput.type = "number";
    priorityInput.min = "0";
    priorityInput.style.width = "70px";
    priorityInput.value = String(source.priority ?? index);
    priorityInput.addEventListener("input", () => (source.priority = Number(priorityInput.value) || 0));
    priorityCell.append(priorityInput);

    const enabledCell = document.createElement("td");
    const enabledInput = document.createElement("input");
    enabledInput.type = "checkbox";
    enabledInput.checked = source.enabled !== false;
    enabledInput.addEventListener("change", () => (source.enabled = enabledInput.checked));
    enabledCell.append(enabledInput);

    const statusCell = document.createElement("td");
    statusCell.className = "hint";
    const statusText = document.createElement("span");
    statusText.className = "source-status";
    statusText.textContent = renderSourceStatus(source);
    statusText.title = statusText.textContent;
    statusCell.append(statusText);

    const removeCell = document.createElement("td");
    if (draftSources.length > 1) {
      const remove = document.createElement("button");
      remove.className = "rules-delete";
      remove.textContent = "✕";
      remove.addEventListener("click", () => {
        draftSources.splice(index, 1);
        renderSources();
      });
      removeCell.append(remove);
    }

    tr.append(urlCell, nameCell, priorityCell, enabledCell, statusCell, removeCell);
    sourceRows.append(tr);
  });
}

document.getElementById("addSource").addEventListener("click", () => {
  draftSources.push({
    id: `new-${Date.now()}`,
    url: "",
    name: "",
    enabled: true,
    priority: draftSources.length
  });
  renderSources();
});

document.getElementById("saveSources").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = i18nText("refreshBusy");
  try {
    const sources = draftSources.filter((source) => (source.url || "").trim());
    applyState(await call({ cmd: "saveSources", sources }));
    applyState(await call({ cmd: "refresh" }));
  } finally {
    button.disabled = false;
    button.textContent = i18nText("saveAndRefresh");
  }
});

if (bypassLanEl) {
  bypassLanEl.addEventListener("change", async () => {
    applyState(await call({ cmd: "setBypassLan", value: bypassLanEl.checked }));
  });
}

document.getElementById("saveCidrs").addEventListener("click", async () => {
  const cidrs = bypassCidrsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  applyState(await call({ cmd: "setBypassCidrs", cidrs }));
  if (cidrStatusEl) cidrStatusEl.textContent = i18nText("cidrsSaved");
});

document.getElementById("webrtcCheck").addEventListener("click", async () => {
  const output = document.getElementById("webrtcResult");
  output.classList.remove("hidden");
  output.textContent = i18nText("webrtcRunning");
  if (typeof RTCPeerConnection === "undefined") {
    output.textContent = i18nText("webrtcNoSupport");
    return;
  }
  const addresses = new Set();
  const pc = new RTCPeerConnection({ iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }] });
  pc.onicecandidate = (event) => {
    if (!event.candidate) return;
    const address = String(event.candidate.candidate).split(" ")[4];
    if (address && !address.endsWith(".local")) addresses.add(address);
  };
  pc.createDataChannel("tabhaze");
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise((resolve) => setTimeout(resolve, 4000));
  pc.close();

  const list = [...addresses];
  const publicAddresses = list.filter((address) => !isPrivateHost(address));
  const detailsText = list.length ? list.join(", ") : i18nText("webrtcNone");
  output.textContent =
    (publicAddresses.length
      ? `${i18nText("webrtcLeak")}: ${publicAddresses.join(", ")}`
      : `${i18nText("webrtcClean")}: ${detailsText}`) +
    "\n" +
    i18nText("webrtcHint");
});

testBtn.addEventListener("click", async () => {
  testBtn.disabled = true;
  testStatusEl.textContent = i18nText("checkingNodes");
  try {
    const result = await call({ cmd: "test" });
    applyState(result);
    const alive = Object.values(result.latency || {}).filter((item) => item.ok).length;
    testStatusEl.textContent = i18nText("aliveCount", [String(alive), String((result.profiles || []).length)]);
  } finally {
    testBtn.disabled = false;
  }
});

pingBtn.addEventListener("click", async () => {
  pingBtn.disabled = true;
  pingStatusEl.textContent = i18nText("checking");
  try {
    const result = await call({ cmd: "ping" });
    pingStatusEl.textContent = result.ok ? i18nText("helperOnline") : i18nText("helperOffline");
    detailsEl.textContent = result.ok
      ? i18nText("nodesInConfig", [String(Object.keys(result.ports || {}).length)])
      : (result.error || "") + "\n\n" + i18nText("setupHint");
    detailsEl.classList.remove("hidden");
  } finally {
    pingBtn.disabled = false;
  }
});

document.getElementById("stop").addEventListener("click", async () => {
  applyState(await call({ cmd: "stop" }));
  setStatus(i18nText("stopped"));
});

document.getElementById("hideDead").addEventListener("click", async () => {
  applyState(await call({ cmd: "hideDeadNodes" }));
});

document.getElementById("clearHistory").addEventListener("click", async () => {
  applyState(await call({ cmd: "clearHistory" }));
});

document.getElementById("exportCsv").addEventListener("click", () => {
  const rows = [["node", "checks", "success_percent", "min_ms", "avg_ms", "max_ms", "last_at"]];
  for (const profile of state.profiles || []) {
    const stats = historyStats((state.history || {})[profile.id]);
    rows.push([
      displayName(profile, state.profilePrefs || {}),
      stats ? stats.checks : 0,
      stats ? stats.successRate : "",
      stats ? stats.min ?? "" : "",
      stats ? stats.avg ?? "" : "",
      stats ? stats.max ?? "" : "",
      stats && stats.lastAt ? new Date(stats.lastAt).toISOString() : ""
    ]);
  }
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "tabhaze-latency.csv";
  link.click();
  URL.revokeObjectURL(link.href);
});

document.getElementById("addRule").addEventListener("click", async () => {
  const pattern = rulePatternEl.value.trim();
  if (!pattern) return;
  const value = ruleActionEl.value;
  const [action, profileId] = value.startsWith("profile:")
    ? ["profile", value.slice("profile:".length)]
    : [value, undefined];
  applyState(await call({ cmd: "addDomainRule", pattern, type: ruleTypeEl.value, action, profileId }));
  rulePatternEl.value = "";
});

async function saveNotificationPrefs() {
  applyState(
    await call({
      cmd: "setNotifications",
      errors: notifyErrorsEl.checked,
      refresh: notifyRefreshEl.checked
    })
  );
}

notifyErrorsEl.addEventListener("change", saveNotificationPrefs);
notifyRefreshEl.addEventListener("change", saveNotificationPrefs);

document.getElementById("exportSettings").addEventListener("click", async () => {
  const result = await call({ cmd: "exportSettings", includeKeys: includeKeysEl.checked });
  if (!result.ok) {
    backupStatusEl.textContent = result.error || i18nText("importFailed");
    return;
  }
  const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `tabhaze-settings-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  backupStatusEl.textContent = i18nText("backupExported");
});

document.getElementById("importSettingsFile").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!window.confirm(i18nText("importConfirm"))) return;
  const text = await file.text();
  const result = await call({ cmd: "importSettings", data: text });
  applyState(result);
  backupStatusEl.textContent = result.ok
    ? i18nText("backupImported")
    : result.error || i18nText("importFailed");
  backupStatusEl.classList.toggle("error", !result.ok);
});

if (autostartEl) {
  autostartEl.addEventListener("change", async () => {
    const result = await call({ cmd: "setAutostart", enabled: autostartEl.checked });
    autostartStatusEl.textContent = result.path || "";
  });
}

document.getElementById("addKeys").addEventListener("click", async () => {
  const text = keyInputEl.value.trim();
  if (!text) return;
  keyStatusEl.textContent = i18nText("checking");
  keyStatusEl.classList.remove("error");
  const result = await call({ cmd: "addKeys", text });
  applyState(result);
  if (!result.ok) {
    keyStatusEl.textContent = result.error || i18nText("importFailed");
    keyStatusEl.classList.add("error");
    return;
  }
  let message = i18nText("keysAdded", [String(result.imported || 0)]);
  if (result.errors && result.errors.length) {
    message += " · " + i18nText("keysErrors", [result.errors.join("; ")]);
  }
  keyStatusEl.textContent = message;
  keyInputEl.value = "";
});

document.getElementById("importFile").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (file) importJsonEl.value = await file.text();
});

document.getElementById("importButton").addEventListener("click", async () => {
  const raw = importJsonEl.value.trim();
  if (!raw) return;
  importStatusEl.textContent = i18nText("checking");
  importStatusEl.classList.remove("error");
  const result = await call({ cmd: "importJson", raw, name: importNameEl.value.trim() });
  applyState(result);
  if (!result.ok) {
    importStatusEl.textContent = result.error || i18nText("importFailed");
    importStatusEl.classList.add("error");
    return;
  }
  let text = i18nText("importedCount", [String(result.imported || 0)]);
  if (result.warnings && result.warnings.length) {
    text += " · " + i18nText("importWarnings", [result.warnings.join("; ")]);
  }
  importStatusEl.textContent = text;
  importJsonEl.value = "";
  importNameEl.value = "";
});

document.getElementById("checkXray").addEventListener("click", async () => {
  xrayStatusEl.textContent = i18nText("checking");
  const result = await call({ cmd: "xrayCheck" });
  if (!result.ok) {
    xrayStatusEl.textContent = result.error || i18nText("xrayUpdateFailed");
    return;
  }
  if (result.update_available) {
    xrayStatusEl.textContent = i18nText("xrayUpdateAvailable", [
      result.latest,
      String(result.current).split(" (")[0]
    ]);
    updateXrayBtn.disabled = false;
  } else {
    xrayStatusEl.textContent = i18nText("xrayUpToDate");
    updateXrayBtn.disabled = true;
  }
});

updateXrayBtn.addEventListener("click", async () => {
  if (!window.confirm(i18nText("xrayUpdateConfirm"))) return;
  updateXrayBtn.disabled = true;
  xrayStatusEl.textContent = i18nText("xrayUpdating");
  const result = await call({ cmd: "xrayUpdate" });
  if (result.ok) {
    xrayStatusEl.textContent = i18nText("xrayUpdated", [String(result.latest || "")]);
    await call({ cmd: "apply" });
  } else {
    xrayStatusEl.textContent = result.error || i18nText("xrayUpdateFailed");
  }
});

document.getElementById("diagnose").addEventListener("click", async () => {
  const profileId = diagSelect.value;
  const profile = (state.profiles || []).find((item) => item.id === profileId);
  const port = (state.ports || {})[profileId];
  if (!port) {
    diagResult.textContent = i18nText("diagNoNodes");
    diagResult.classList.remove("hidden");
    return;
  }
  diagResult.textContent = i18nText("checking");
  diagResult.classList.remove("hidden");
  const result = await call({ cmd: "diagnose", port });
  const yes = i18nText("diagYes");
  const no = i18nText("diagNo");
  const lines = [
    `${i18nText("tableNode")}: ${profile ? displayName(profile, state.profilePrefs || {}) : profileId}`,
    `${i18nText("diagPort")}: ${port} (${result.port_open ? i18nText("diagPortOpen") : i18nText("diagPortClosed")})`,
    `${i18nText("diagExitIp")}: ${result.exit_ip || "—"}`,
    `${i18nText("diagHttp")}: ${result.http_ok ? yes : no}`,
    `IPv4: ${result.ipv4_ok ? yes : no}`,
    `IPv6: ${result.ipv6_ok ? yes : no}`,
    `${i18nText("diagLatency")}: ${result.latency_ms ? result.latency_ms + " ms" : "—"}`
  ];
  if (result.error) lines.push(`${i18nText("diagError")}: ${result.error}`);
  lastReport = lines.join("\n");
  diagResult.textContent = lastReport;
});

copyReportBtn.addEventListener("click", async () => {
  if (!lastReport) return;
  try {
    await navigator.clipboard.writeText(lastReport);
    setStatus(i18nText("reportCopied"));
  } catch (_) {
    setStatus(lastReport);
  }
});

document.getElementById("setupCopy").addEventListener("click", async () => {
  const text = isWindows() ? "python install.py" : "python3 install.py";
  try {
    await navigator.clipboard.writeText(text);
    setupStatusEl.textContent = i18nText("copied");
  } catch (_) {
    setupStatusEl.textContent = text;
  }
});

document.getElementById("setupRetry").addEventListener("click", async () => {
  setupStatusEl.textContent = i18nText("checking");
  const ping = await call({ cmd: "ping" });
  if (ping && ping.ok && ping.xray) {
    setupStatusEl.textContent = i18nText("helperOnline");
    showSetup(false);
    applyState(await call({ cmd: "apply" }));
  } else {
    setupStatusEl.textContent = i18nText("helperOffline");
  }
});

function isWindows() {
  return /Windows/i.test(navigator.userAgent);
}

function setupCommand() {
  return isWindows() ? "install.bat" : "python3 install.py";
}

function showSetup(visible) {
  setupEl.classList.toggle("hidden", !visible);
  setupCmdEl.textContent = setupCommand();
  if (setupLeadEl) setupLeadEl.textContent = i18nText(isWindows() ? "setupLeadWindows" : "setupLead");
  if (setupHintEl) setupHintEl.textContent = i18nText(isWindows() ? "setupHintWindows" : "setupHint");
}

document.getElementById("setupDownload").addEventListener("click", () => {
  browser.tabs.create({ url: "https://github.com/Tochki/Tabhaze/releases/latest" });
});

(async () => {
  const storedTab = await browser.storage.local.get({ optionsTab: "general" });
  selectTab(storedTab.optionsTab || "general", false);
  const theme = await applyStoredTheme();
  if (themeModeEl) themeModeEl.value = theme.themeMode || "auto";
  if (themeAccentEl) themeAccentEl.value = theme.themeAccent || "blue";
  const { preference } = await setupI18n();
  fillLanguageSelect(document.getElementById("lang"), preference);
  localizeDocument();
  document.title = i18nText("optionsTitle");
  state = await call({ cmd: "getState" });
  applyState(state);
  const ping = await call({ cmd: "ping" });
  if (ping && ping.ok && ping.xray && xrayVersionEl) {
    xrayVersionEl.textContent = ping.xray.split(" (")[0];
  }
  showSetup(!ping || ping.ok === false || !ping.xray);

  const applyThemeFromControls = () => saveTheme(themeModeEl.value, themeAccentEl.value);
  themeModeEl?.addEventListener("change", applyThemeFromControls);
  themeAccentEl?.addEventListener("change", applyThemeFromControls);
  const autostart = await call({ cmd: "autostartStatus" });
  if (autostart && autostart.ok) {
    if (autostartEl) autostartEl.checked = Boolean(autostart.enabled);
    if (autostartStatusEl) autostartStatusEl.textContent = autostart.path || "";
  }
})();
