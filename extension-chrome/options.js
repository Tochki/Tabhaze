const urlsEl = document.getElementById("urls");
const statusEl = document.getElementById("status");
const testBtn = document.getElementById("test");
const testStatusEl = document.getElementById("testStatus");
const nodesEl = document.getElementById("nodes");
const nodesBody = nodesEl.querySelector("tbody");
const pingBtn = document.getElementById("ping");
const pingStatusEl = document.getElementById("pingStatus");
const detailsEl = document.getElementById("details");

let state = null;
const call = (message) => chrome.runtime.sendMessage(message);

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function applyState(next) {
  if (!next) return;
  state = { ...state, ...next };
  urlsEl.value = (state.subscriptionUrls || []).join("\n");
  if (state.hostError) setStatus(state.hostError, true);
  else if (state.subscriptionError) setStatus(state.subscriptionError, true);
  else {
    setStatus(
      state.lastRefresh
        ? `Узлов: ${state.profiles.length}, активно: ${Object.keys(state.ports || {}).length}. Обновлено ${new Date(state.lastRefresh).toLocaleString("ru")}`
        : "Подписка ещё не загружалась"
    );
  }
  if (state.latency && Object.keys(state.latency).length) renderLatency();
}

function renderLatency() {
  const latency = state.latency || {};
  const entries = state.profiles.map((profile) => ({ profile, latency: latency[profile.id] }));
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
    status.textContent = !item ? "не проверялся" : item.ok ? "работает" : item.error || "не отвечает";
    tr.append(name, ping, status);
    nodesBody.append(tr);
  }
  nodesEl.classList.remove("hidden");
}

document.getElementById("save").addEventListener("click", async () => {
  const urls = urlsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  applyState(await call({ cmd: "saveSubscriptions", urls }));
  setStatus("Сохранено");
});

document.getElementById("refresh").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = "Обновляю…";
  try {
    const urls = urlsEl.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    await call({ cmd: "saveSubscriptions", urls });
    applyState(await call({ cmd: "refresh" }));
  } finally {
    button.disabled = false;
    button.textContent = "Обновить и применить";
  }
});

testBtn.addEventListener("click", async () => {
  testBtn.disabled = true;
  testStatusEl.textContent = "Проверяю узлы…";
  try {
    applyState(await call({ cmd: "test" }));
    const alive = Object.values(state.latency || {}).filter((item) => item.ok).length;
    testStatusEl.textContent = `Отвечают ${alive} из ${state.profiles.length}`;
  } finally {
    testBtn.disabled = false;
  }
});

pingBtn.addEventListener("click", async () => {
  pingBtn.disabled = true;
  pingStatusEl.textContent = "Спрашиваю хелпер…";
  try {
    const result = await call({ cmd: "test" });
    applyState(result);
    pingStatusEl.textContent = result.ok ? "Узлы проверены" : "Хелпер не отвечает";
    detailsEl.textContent = result.ok
      ? `Узлов в конфиге: ${Object.keys(result.ports || {}).length}`
      : (result.error || "") + "\n\nУстановка: см. README, раздел для Chrome.";
    detailsEl.classList.remove("hidden");
  } finally {
    pingBtn.disabled = false;
  }
});

document.getElementById("stop").addEventListener("click", async () => {
  applyState(await call({ cmd: "stop" }));
  setStatus("Xray остановлен, прокси выключен");
});

(async () => {
  state = await call({ cmd: "getState" });
  applyState(state);
})();
