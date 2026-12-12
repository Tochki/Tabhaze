let currentTabId = null;
let currentState = null;

const listEl = document.getElementById("list");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");
const searchEl = document.getElementById("search");
const refreshBtn = document.getElementById("refresh");
const optionsBtn = document.getElementById("options");

async function init() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab ? tab.id : null;
  currentState = await browser.runtime.sendMessage({
    cmd: "getState",
    tabId: currentTabId
  });
  render();
  // The background measures latency right after applying profiles; poll a few
  // times so the popup fills in with fresh numbers without reopening.
  for (let i = 0; i < 60 && currentState && currentState.testing; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    currentState = await browser.runtime.sendMessage({
      cmd: "getState",
      tabId: currentTabId
    });
    render();
  }
}

function setState(next) {
  if (!next || next.ok === false) return;
  currentState = { ...currentState, ...next };
}

function latencyOf(profileId) {
  return (currentState.latency || {})[profileId];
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
  if (!currentState) return;
  const { profiles, ports, tabProfileId, running, hostError, subscriptionError, testing } =
    currentState;

  if (testing) {
    statusEl.textContent = "измеряю пинг…";
  } else if (running) {
    statusEl.textContent = `Xray запущен · узлов: ${Object.keys(ports).length}`;
  } else {
    statusEl.textContent = profiles.length ? "Xray не запущен" : "нет узлов";
  }

  const problem = hostError || subscriptionError;
  errorEl.textContent = problem || "";
  errorEl.classList.toggle("hidden", !problem);

  const query = searchEl.value.trim().toLowerCase();
  const items = [
    {
      id: null,
      label: "Без VPN (напрямую)",
      sub: "",
      selected: !tabProfileId
    }
  ];

  for (const profile of sortProfiles(profiles)) {
    if (query && !profile.name.toLowerCase().includes(query)) continue;
    const latency = latencyOf(profile.id);
    let sub = "—";
    let tone = "unknown";
    if (latency && latency.ok) {
      sub = `${latency.ms} мс`;
      tone = "good";
    } else if (latency) {
      sub = latency.error || "не отвечает";
      tone = "bad";
    } else if (testing) {
      sub = "…";
    }
    items.push({
      id: profile.id,
      label: profile.name,
      sub,
      tone,
      selected: profile.id === tabProfileId,
      disabled: !ports[profile.id]
    });
  }

  listEl.textContent = "";
  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Ничего не найдено";
    listEl.append(empty);
    return;
  }

  for (const item of items) {
    const li = document.createElement("li");
    li.className = item.selected ? "selected" : "";
    if (item.disabled) li.style.opacity = 0.5;

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = item.label;

    const meta = document.createElement("span");
    meta.className = `meta ${item.tone || ""}`;
    meta.textContent = item.sub;

    const check = document.createElement("span");
    check.className = "check";
    check.textContent = item.selected ? "✓" : "";

    li.append(name, meta, check);
    li.addEventListener("click", () => choose(item.id));
    listEl.append(li);
  }
}

async function choose(profileId) {
  if (profileId && !currentState.ports[profileId]) return;
  const next = await browser.runtime.sendMessage({
    cmd: "setTabProfile",
    tabId: currentTabId,
    profileId
  });
  setState(next);
  render();
}

searchEl.addEventListener("input", render);

refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Обновляю…";
  try {
    const next = await browser.runtime.sendMessage({ cmd: "refresh" });
    setState(next);
    if (next && next.ok === false) {
      errorEl.textContent = next.error || "Не удалось обновить подписку";
      errorEl.classList.remove("hidden");
    }
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "↻ Обновить";
    render();
  }
});

optionsBtn.addEventListener("click", () => browser.runtime.openOptionsPage());

init();
