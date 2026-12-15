/* Тема и акцент: AUTO следует браузеру, светлая и тёмная переопределяют его. */

async function applyStoredTheme() {
  const stored = await browser.storage.local.get({ themeMode: "auto", themeAccent: "blue" });
  applyTheme(stored.themeMode, stored.themeAccent);
  return stored;
}

function applyTheme(mode, accent) {
  const root = document.documentElement;
  if (mode === "light" || mode === "dark") root.dataset.theme = mode;
  else delete root.dataset.theme;
  root.style.setProperty("--accent", themeAccentColor(accent));
}

async function saveTheme(mode, accent) {
  await browser.storage.local.set({ themeMode: mode, themeAccent: accent });
  applyTheme(mode, accent);
}
