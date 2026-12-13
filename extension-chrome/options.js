const urlsEl = document.getElementById("urls");
const statusEl = document.getElementById("status");
const testBtn = document.getElementById("test");
const testStatusEl = document.getElementById("testStatus");
const nodesEl = document.getElementById("nodes");
const nodesBody = nodesEl.querySelector("tbody");

let state = null;
const call = (message) => chrome.runtime.sendMessage(message);

function applyState(next) {
  if (!next) return;
  state = { ...(state || {}), ...next };
  urlsEl.value = (state.subscriptionUrls || []).join("\n");
  const active = state.activeId ? Object.keys(state.ports || {}).length : 0;
  statusEl.textContent = state.lastRefresh
    ? i18n("statusSummary", [String((state.profiles || []).length), String(active), new Date(state.lastRefresh).toLocaleString()])
    : i18n("statusNever");
  statusEl.classList.toggle("error", Boolean(state.hostError || state.subscriptionError));

  const latency = state.latency || {};
  const entries = (state.profiles || []).map((profile) => ({ profile, latency: latency[profile.id] }));
  entries.sort((a, b) => (!a.latency ? 1 : a.latency.ok ? 0 : 2) - (!b.latency ? 1 : b.latency.ok ? 0 : 2) || (a.latency?.ms || 0) - (b.latency?.ms || 0));
  nodesBody.textContent = "";
  nodesEl.classList.toggle("hidden", entries.length === 0);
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
}

document.getElementById("save").addEventListener("click", async () => {
  const urls = urlsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  applyState(await call({ cmd: "saveSubscriptions", urls }));
});

document.getElementById("refresh").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const urls = urlsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    await call({ cmd: "saveSubscriptions", urls });
    applyState(await call({ cmd: "refresh" }));
  } finally {
    button.disabled = false;
  }
});

testBtn.addEventListener("click", async () => {
  testBtn.disabled = true;
  testStatusEl.textContent = i18n("checkingNodes");
  try {
    applyState(await call({ cmd: "test" }));
    const alive = Object.values(state.latency || {}).filter((item) => item.ok).length;
    testStatusEl.textContent = i18n("aliveCount", [String(alive), String((state.profiles || []).length)]);
  } finally {
    testBtn.disabled = false;
  }
});

document.getElementById("stop").addEventListener("click", async () => {
  applyState(await call({ cmd: "stop" }));
});

(async () => {
  const { preference } = await setupI18n();
  fillLanguageSelect(document.getElementById("lang"), preference);
  localizeDocument();
  document.title = i18n("extName");
  state = await call({ cmd: "getState" });
  applyState(state);
})();
