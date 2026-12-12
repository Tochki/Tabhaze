let state = null;

const listEl = document.getElementById("list");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");
const searchEl = document.getElementById("search");
const refreshBtn = document.getElementById("refresh");
const optionsBtn = document.getElementById("options");

const call = (message) => chrome.runtime.sendMessage(message);

async function init() {
  state = await call({ cmd: "getState" });
  render();
  for (let i = 0; i < 60 && state && state.testing; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    state = await call({ cmd: "getState" });
    render();
  }
}

function latencyOf(id) {
  return (state.latency || {})[id];
}

function sorted(profiles) {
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
  const { profiles, ports, activeId, hostError, subscriptionError, testing } = state;

  statusEl.textContent = testing
    ? "измеряю пинг…"
    : activeId
      ? "VPN включён"
      : "VPN выключен";

  const problem = hostError || subscriptionError;
  errorEl.textContent = problem || "";
  errorEl.classList.toggle("hidden", !problem);

  const query = searchEl.value.trim().toLowerCase();
  const items = [{ id: null, label: "Без VPN (напрямую)", sub: "", tone: "" }];
  for (const profile of sorted(profiles)) {
    if (query && !profile.name.toLowerCase().includes(query)) continue;
    const latency = latencyOf(profile.id);
    let sub = "—";
    let tone = "";
    if (latency && latency.ok) {
      sub = `${latency.ms} мс`;
      tone = "good";
    } else if (latency) {
      sub = latency.error || "не отвечает";
      tone = "bad";
    } else if (testing) {
      sub = "…";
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
    meta.className = `meta ${item.tone}`;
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
  if (profileId && !state.ports[profileId]) return;
  state = await call({ cmd: "setActive", profileId });
  render();
}

searchEl.addEventListener("input", render);

refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Обновляю…";
  try {
    state = await call({ cmd: "refresh" });
    if (state && state.ok === false) {
      errorEl.textContent = state.error || "Не удалось обновить подписку";
      errorEl.classList.remove("hidden");
    }
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "↻ Обновить";
    render();
  }
});

optionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());

init();
