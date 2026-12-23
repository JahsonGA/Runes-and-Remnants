// =========================================================
// Runes & Remnants — help: hover text, the guide, and settings that ease use
//
//   Hover help      every `title` in an R&R window becomes a Foundry tooltip,
//                   which also shows on keyboard focus. Icon-only controls
//                   keep the text as their accessible name. Can be turned off.
//   Opening tab     which tab the toolbar button opens the hub on.
//   Welcome         a one-time chat message, to you only, pointing at the
//                   guide. Shown once per user, then never again.
//   Open the guide  a button in the module's settings.
//
// The guide itself is the "Runes & Remnants Guide" journal in the module's
// Guide compendium, built by scripts/build-guide-journal.mjs.
//
// applyHoverHelp is pure apart from the element it's given, so it's testable
// without Foundry.
// =========================================================

export const MODULE_ID = "runes-and-remnants";

export const HELP_SETTINGS = {
  hoverHelp: "hoverHelp",
  openingTab: "openingTab",
  welcome: "showWelcome",
  guideMenu: "openGuide"
};

export const GUIDE_PACK = `${MODULE_ID}.guide`;
export const GUIDE_NAME = "Runes & Remnants Guide";

export const OPENING_TABS = { harvest: "Harvest", crafting: "Crafting", enchanting: "Enchanting" };

/** The classes that mark an element as part of this module, for the render hooks. */
const OUR_ROOTS = [".rnr-harvest", ".rnr-hub", ".rnr-reward", ".rnr-harvest-summary"];

/**
 * Turn every `title` under `root` into a Foundry tooltip, or remove it.
 *
 * A native title tooltip appears late, can't be reached by keyboard, and
 * would show alongside Foundry's own. data-tooltip fixes all three. An element
 * with no visible text of its own (an ✕, an icon) also gets the text as its
 * aria-label, so a screen reader names it either way.
 *
 * @param {Element} root
 * @param {boolean} enabled  false removes the hover text but keeps the names
 * @returns {number} how many elements were changed
 */
export function applyHoverHelp(root, enabled = true) {
  if (!root?.querySelectorAll) return 0;
  const nodes = [...(root.matches?.("[title]") ? [root] : []), ...root.querySelectorAll("[title]")];
  for (const el of nodes) {
    const text = (el.getAttribute("title") ?? "").trim();
    el.removeAttribute("title");
    if (!text) continue;
    const ownText = (el.textContent ?? "").replace(/[✕▲▼◈?!•·]/g, "").trim();
    if (!ownText && !el.hasAttribute("aria-label") && !el.hasAttribute("alt")) {
      el.setAttribute("aria-label", text);
    }
    if (enabled) el.setAttribute("data-tooltip", text);
    else el.removeAttribute("data-tooltip");
  }
  return nodes.length;
}

/** Whether an element belongs to one of this module's windows or cards. */
export function isOurs(el) {
  return Boolean(el && OUR_ROOTS.some(sel => el.matches?.(sel) || el.querySelector?.(sel)));
}

function setting(key, fallback) {
  try { return globalThis.game.settings.get(MODULE_ID, key); } catch { return fallback; }
}

/** The tab the toolbar button should open the hub on. */
export function openingTab() {
  const tab = setting(HELP_SETTINGS.openingTab, "harvest");
  return OPENING_TABS[tab] ? tab : "harvest";
}

/** Open the guide journal, or say plainly why it couldn't be found. */
export async function openGuide() {
  const pack = globalThis.game?.packs?.get(GUIDE_PACK);
  const index = pack ? await pack.getIndex() : null;
  const entry = index ? [...index].find(e => e.name === GUIDE_NAME) : null;
  if (!entry) {
    globalThis.ui?.notifications?.warn("The Runes & Remnants guide isn't in the Guide compendium. Reinstall the module to restore it.");
    return null;
  }
  const doc = await pack.getDocument(entry._id);
  doc?.sheet?.render(true);
  return doc;
}

/** A settings-menu "button" that opens the guide instead of a form. */
function guideMenuClass() {
  const Base = globalThis.foundry?.applications?.api?.ApplicationV2 ?? globalThis.Application ?? class {};
  return class OpenGuide extends Base {
    render() { openGuide(); return this; }
  };
}

/** The one-time welcome: a chat message only this user sees. */
async function maybeWelcome() {
  if (!setting(HELP_SETTINGS.welcome, false)) return;
  await globalThis.game.settings.set(MODULE_ID, HELP_SETTINGS.welcome, false);
  const pack = globalThis.game.packs.get(GUIDE_PACK);
  const index = pack ? await pack.getIndex() : null;
  const entry = index ? [...index].find(e => e.name === GUIDE_NAME) : null;
  const link = entry ? `@UUID[Compendium.${GUIDE_PACK}.JournalEntry.${entry._id}]{${GUIDE_NAME}}` : `the ${GUIDE_NAME} journal`;
  await globalThis.ChatMessage.create({
    whisper: [globalThis.game.user.id],
    speaker: { alias: "Runes & Remnants" },
    content: `<div class="rnr-harvest-summary"><h3>Runes &amp; Remnants</h3>
      <p>Open the hub from the mortar-and-pestle button in the token controls, or from a corpse's token HUD to harvest it.</p>
      <p>New to it? Read ${link}: how harvesting, crafting and enchanting work, what every component makes, and some gear to aim for.</p>
      <p class="muted">Shown once. Turn on "Show the getting-started message" in the module settings to see it again.</p></div>`
  });
}

/** Register the settings and the guide button. Call from the init hook. */
export function registerHelpSettings() {
  const s = globalThis.game.settings;
  s.registerMenu(MODULE_ID, HELP_SETTINGS.guideMenu, {
    name: "Guide",
    label: "Open the guide",
    hint: "How to harvest, craft and enchant, what every component makes, and gear combinations to aim for.",
    icon: "fas fa-book-open",
    type: guideMenuClass(),
    restricted: false
  });
  s.register(MODULE_ID, HELP_SETTINGS.hoverHelp, {
    name: "Show hover help",
    hint: "Explains fields, icons and buttons in Runes & Remnants windows when you hover over them or move to them with the keyboard.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  s.register(MODULE_ID, HELP_SETTINGS.openingTab, {
    name: "Opening tab",
    hint: "Which tab the hub opens on from the token controls button. Opening it from a corpse always starts on Harvest.",
    scope: "client",
    config: true,
    type: String,
    choices: OPENING_TABS,
    default: "harvest"
  });
  s.register(MODULE_ID, HELP_SETTINGS.welcome, {
    name: "Show the getting-started message",
    hint: "Shows a short chat message, to you only, the next time the world loads, then turns itself off.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
}

/** Hooks that apply hover help to every window and chat card the module draws. */
export function installHoverHelp() {
  const apply = (_app, html) => {
    const el = html?.[0] ?? html;
    if (isOurs(el)) applyHoverHelp(el, setting(HELP_SETTINGS.hoverHelp, true));
  };
  globalThis.Hooks.on("renderApplicationV2", apply);
  globalThis.Hooks.on("renderApplication", apply);
  // v13 renamed the chat hook and warns about the old name, so use one.
  const newChat = Number(globalThis.game?.release?.generation ?? 0) >= 13;
  globalThis.Hooks.on(newChat ? "renderChatMessageHTML" : "renderChatMessage", (_msg, html) => apply(null, html));
}

/** Ready-time work. */
export function initHelp() {
  maybeWelcome().catch(err => console.warn("Runes & Remnants | welcome message failed", err));
}
