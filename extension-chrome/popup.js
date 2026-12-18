let state = null;
const listEl = document.getElementById("list");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");
const searchEl = document.getElementById("search");
const refreshBtn = document.getElementById("refresh");
const pingBtn = document.getElementById("ping");
const optionsBtn = document.getElementById("options");

const call = (message) => chrome.runtime.sendMessage(message);

async function init() {
  const { preference } = await setupI18n();
  localizeDocument();
  fillLanguageSelect(document.getElementById("lang"), preference);
  document.title = i18n("extName");
  state = await call({ cmd: "getState" });
  render();
}

function latencyOf(profileId) {
  return (state.latency || {})[profileId];
}

function sortProfiles(profiles) {
  const rank = (profile) => {
    const latency = latencyOf(profile.id);
    if (latency && latency.ok) return [0, latency.ms];
    if (!latency) return [1, 0];
    return [2, 0];
  };
  return [...profiles].sort((a, b) => {
    const [ra, ma] = rank(a);
    const [rb, mb] = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0 && ma !== mb) return ma - mb;
    return a.name.localeCompare(b.name, "ru");
  });
}

function render() {
  if (!state) return;
  const { profiles, ports, activeId, subscriptionError, hostError, testing } = state;

  statusEl.textContent = testing
    ? i18n("statusTesting")
    : activeId
      ? i18n("statusRunning", [String(Object.keys(ports).length)])
      : i18n("statusStopped");

  const problem = hostError || subscriptionError;
  errorEl.textContent = problem || "";
  errorEl.classList.toggle("hidden", !problem);

  const query = searchEl.value.trim().toLowerCase();
  const items = [{ id: null, label: i18n("direct"), sub: "", tone: "" }];

  const bestId = chooseFastest(state.latency, ports, {}, profiles);
  const bestLatency = bestId ? latencyOf(bestId) : null;
  items.push({
    id: "auto",
    label: `⚡ ${i18n("fastest")}`,
    sub: bestLatency ? `${bestLatency.ms} мс` : "—",
    tone: bestLatency ? "good" : "",
    selected: activeId === "auto",
    disabled: !bestId
  });

  for (const profile of sortProfiles(profiles)) {
    if (query && !profile.name.toLowerCase().includes(query)) continue;
    const latency = latencyOf(profile.id);
    let sub = "—";
    let tone = "";
    if (latency && latency.ok) {
      sub = `${latency.ms} мс`;
      tone = "good";
    } else if (latency) {
      sub = latency.error || i18n("unreachable");
      tone = "bad";
    } else if (testing) {
      sub = i18n("measuring");
    }
    items.push({ id: profile.id, label: profile.name, sub, tone, disabled: !ports[profile.id] });
  }

  listEl.textContent = "";
  for (const item of items) {
    const li = document.createElement("li");
    li.className = item.id === activeId ? "selected" : "";
    if (item.disabled) li.style.opacity = 0.5;
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = item.label;
    const meta = document.createElement("span");
    meta.className = `meta ${item.tone || ""}`;
    meta.textContent = item.sub;
    const check = document.createElement("span");
    check.className = "check";
    check.textContent = item.id === activeId ? "✓" : "";
    li.append(name, meta, check);
    li.addEventListener("click", () => choose(item.id));
    listEl.append(li);
  }
}

async function choose(profileId) {
  if (profileId && profileId !== "auto" && !state.ports[profileId]) return;
  state = await call({ cmd: "setActive", profileId });
  render();
}

searchEl.addEventListener("input", render);

refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  refreshBtn.textContent = i18n("refreshBusy");
  try {
    state = await call({ cmd: "refresh" });
    render();
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = i18n("refresh");
  }
});

pingBtn.addEventListener("click", async () => {
  pingBtn.disabled = true;
  pingBtn.textContent = i18n("checking");
  try {
    state = await call({ cmd: "test" });
    render();
  } finally {
    pingBtn.disabled = false;
    pingBtn.textContent = i18n("ping");
  }
});

optionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());

init();
