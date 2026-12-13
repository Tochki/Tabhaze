let currentTabId = null;
let currentState = null;
let currentUrl = "";

const listEl = document.getElementById("list");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");
const searchEl = document.getElementById("search");
const refreshBtn = document.getElementById("refresh");
const pingBtn = document.getElementById("ping");
const optionsBtn = document.getElementById("options");

async function init() {
  await applyStoredTheme();
  const { preference } = await setupI18n();
  localizeDocument();
  fillLanguageSelect(document.getElementById("lang"), preference);
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab ? tab.id : null;
  currentUrl = tab && tab.url ? tab.url : "";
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
    const favoriteA = isFavorite(a, currentState.profilePrefs || {});
    const favoriteB = isFavorite(b, currentState.profilePrefs || {});
    if (favoriteA !== favoriteB) return favoriteA ? -1 : 1;
    const [ra, ma] = rank(a);
    const [rb, mb] = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0 && ma !== mb) return ma - mb;
    return a.name.localeCompare(b.name, "ru");
  });
}

function render() {
  if (!currentState) return;
  const { ports, tabProfileId, running, hostError, subscriptionError, testing } = currentState;
  const profilePrefs = currentState.profilePrefs || {};
  const profiles = (currentState.profiles || []).filter((profile) => !isHidden(profile, profilePrefs));

  if (testing) {
    statusEl.textContent = i18n("statusTesting");
  } else if (running) {
    statusEl.textContent = i18n("statusRunning", [String(Object.keys(ports).length)]);
  } else {
    statusEl.textContent = profiles.length ? i18n("statusStopped") : i18n("statusNoNodes");
  }

  const assigned = currentState.tabProfileId;
  const resolvedId =
    assigned === "auto"
      ? chooseFastest(currentState.latency, ports, profilePrefs, currentState.profiles || [])
      : assigned;
  const blocked = Boolean(assigned) && !proxyForProfile(ports, resolvedId);

  const siteActions = document.getElementById("siteActions");
  const host = hostFromUrl(currentUrl);
  if (siteActions) siteActions.classList.toggle("hidden", !host || !profiles.length);

  const problem = blocked ? i18n("blockedNotice") : hostError || subscriptionError;
  errorEl.textContent = problem || "";
  errorEl.classList.toggle("hidden", !problem);

  const query = searchEl.value.trim().toLowerCase();
  const items = [
    {
      id: null,
      label: i18n("direct"),
      sub: "",
      selected: !tabProfileId
    }
  ];

  const bestId = chooseFastest(currentState.latency, ports, profilePrefs, currentState.profiles || []);
  const bestLatency = bestId ? currentState.latency[bestId] : null;
  items.push({
    id: "auto",
    label: `⚡ ${i18n("fastest")}`,
    sub: bestLatency ? `${bestLatency.ms} мс` : "—",
    tone: bestLatency ? "good" : "",
    selected: tabProfileId === "auto",
    disabled: !bestId
  });

  for (const profile of sortProfiles(profiles)) {
    if (query && !profile.name.toLowerCase().includes(query)) continue;
    const latency = latencyOf(profile.id);
    let sub = "—";
    let tone = "unknown";
    if (latency && latency.ok) {
      sub = `${latency.ms} мс`;
      tone = "good";
    } else if (latency) {
      sub = latency.error || i18n("unreachable");
      tone = "bad";
    } else if (testing) {
      sub = i18n("measuring");
    }
    items.push({
      id: profile.id,
      label: `${isFavorite(profile, profilePrefs) ? "★ " : ""}${displayName(profile, profilePrefs)}`,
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
    empty.textContent = i18n("empty");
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
  if (profileId && profileId !== "auto" && !currentState.ports[profileId]) return;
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
  refreshBtn.textContent = i18n("refreshBusy");
  try {
    const next = await browser.runtime.sendMessage({ cmd: "refresh" });
    setState(next);
    if (next && next.ok === false) {
      errorEl.textContent = next.error || i18n("refreshFailed");
      errorEl.classList.remove("hidden");
    }
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = i18n("refresh");
    render();
  }
});

async function addSiteRule(action) {
  const host = hostFromUrl(currentUrl);
  if (!host) return;
  let profileId;
  if (action === "profile") {
    profileId =
      currentState.tabProfileId && currentState.tabProfileId !== "auto"
        ? currentState.tabProfileId
        : chooseFastest(
            currentState.latency,
            currentState.ports,
            currentState.profilePrefs || {},
            currentState.profiles || []
          );
    if (!profileId) {
      statusEl.textContent = i18n("noProfileForRule");
      return;
    }
  }
  const next = await browser.runtime.sendMessage({
    cmd: "addDomainRule",
    pattern: host,
    type: "exact",
    action,
    profileId
  });
  setState(next);
  statusEl.textContent = i18n("ruleSaved");
}

document.getElementById("siteDirect").addEventListener("click", () => addSiteRule("direct"));
document.getElementById("siteVpn").addEventListener("click", () => addSiteRule("profile"));

pingBtn.addEventListener("click", async () => {
  pingBtn.disabled = true;
  pingBtn.textContent = i18n("pinging");
  try {
    await browser.runtime.sendMessage({ cmd: "test" });
    currentState = await browser.runtime.sendMessage({
      cmd: "getState",
      tabId: currentTabId
    });
  } finally {
    pingBtn.disabled = false;
    pingBtn.textContent = i18n("ping");
    render();
  }
});

optionsBtn.addEventListener("click", () => browser.runtime.openOptionsPage());
document.getElementById("info").addEventListener("click", () => {
  browser.runtime.sendMessage({ cmd: "openGuide" });
});

init();
