/* Manual language override: the extension follows the browser language by
   default, but the user can force Russian or English. */

const UI_LANGUAGES = ["auto", "ru", "en"];

function autoLanguage() {
  const ui = (browser.i18n.getUILanguage() || "").toLowerCase();
  return ui.startsWith("ru") ? "ru" : "en";
}

async function setupI18n() {
  const stored = await browser.storage.local.get({ uiLanguage: "auto" });
  const preference = UI_LANGUAGES.includes(stored.uiLanguage) ? stored.uiLanguage : "auto";
  const language = preference === "auto" ? autoLanguage() : preference;

  try {
    const response = await fetch(browser.runtime.getURL(`_locales/${language}/messages.json`));
    if (response.ok) globalThis.__i18nMessages = await response.json();
  } catch (_) {
    /* keep whatever table is already loaded (or fall back to browser.i18n) */
  }

  document.documentElement.lang = language;
  return { preference, language };
}

async function setUiLanguage(preference) {
  await browser.storage.local.set({ uiLanguage: preference });
  window.location.reload();
}

function fillLanguageSelect(select, preference) {
  if (!select) return;
  select.value = preference;
  select.addEventListener("change", () => setUiLanguage(select.value));
}
