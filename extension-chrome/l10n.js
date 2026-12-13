/* Manual language override for the Chrome build. */

const UI_LANGUAGES = ["auto", "ru", "en"];

function autoLanguage() {
  const ui = (chrome.i18n.getUILanguage() || "").toLowerCase();
  return ui.startsWith("ru") ? "ru" : "en";
}

async function setupI18n() {
  const stored = await chrome.storage.local.get({ uiLanguage: "auto" });
  const preference = UI_LANGUAGES.includes(stored.uiLanguage) ? stored.uiLanguage : "auto";
  const language = preference === "auto" ? autoLanguage() : preference;
  try {
    const response = await fetch(chrome.runtime.getURL(`_locales/${language}/messages.json`));
    if (response.ok) globalThis.__i18nMessages = await response.json();
  } catch (_) {
    /* keep the table from the stub or fall back to chrome.i18n */
  }
  document.documentElement.lang = language;
  return { preference, language };
}

async function setUiLanguage(preference) {
  await chrome.storage.local.set({ uiLanguage: preference });
  window.location.reload();
}

function fillLanguageSelect(select, preference) {
  if (!select) return;
  select.value = preference;
  select.addEventListener("change", () => setUiLanguage(select.value));
}
