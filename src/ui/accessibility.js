// =========================================================
// Runes & Remnants — accessibility settings
//
// Four per-user settings, so each player sets what they need on their own
// screen without changing anyone else's:
//
//   Text size       Normal, Larger (115%) or Largest (130%)
//   High contrast   brighter text, solid backgrounds, heavier borders
//   Readable font   a plain sans-serif with more letter and line spacing
//   Reduce motion   stops the module's animations, on top of the
//                   operating system's own reduced-motion setting
//
// Each one is a class (or a CSS variable) on <body>, so the stylesheet does
// the work and every window, chat card and reward panel picks it up,
// including ones opened after the setting changed.
//
// applyAccessibility is pure apart from the element it's given, so it's
// testable without Foundry.
// =========================================================

export const MODULE_ID = "runes-and-remnants";

/** Text size choices, as a percentage. */
export const TEXT_SIZES = { 100: "Normal", 115: "Larger", 130: "Largest" };

export const A11Y_SETTINGS = {
  textSize: "a11yTextSize",
  highContrast: "a11yHighContrast",
  readableFont: "a11yReadableFont",
  reduceMotion: "a11yReduceMotion"
};

/** The body class each on/off setting adds. */
export const A11Y_CLASSES = {
  highContrast: "rnr-a11y-contrast",
  readableFont: "rnr-a11y-font",
  reduceMotion: "rnr-a11y-motion"
};

/**
 * Put the settings onto an element, normally document.body.
 *
 * @param {HTMLElement} el
 * @param {{ textSize?: number|string, highContrast?: boolean,
 *           readableFont?: boolean, reduceMotion?: boolean }} values
 */
export function applyAccessibility(el, values = {}) {
  if (!el) return;
  for (const [key, cls] of Object.entries(A11Y_CLASSES)) {
    el.classList.toggle(cls, Boolean(values[key]));
  }
  const pct = Number(values.textSize);
  const size = TEXT_SIZES[pct] ? pct : 100;
  if (size === 100) el.style.removeProperty("--rnr-text-scale");
  else el.style.setProperty("--rnr-text-scale", String(size / 100));
}

/** The current values, read from Foundry's settings. */
export function readAccessibility(settings = globalThis.game?.settings) {
  const get = key => {
    try { return settings.get(MODULE_ID, key); } catch { return undefined; }
  };
  return {
    textSize: get(A11Y_SETTINGS.textSize),
    highContrast: get(A11Y_SETTINGS.highContrast),
    readableFont: get(A11Y_SETTINGS.readableFont),
    reduceMotion: get(A11Y_SETTINGS.reduceMotion)
  };
}

/** Re-apply everything after any one setting changes. */
function refresh() {
  applyAccessibility(globalThis.document?.body, readAccessibility());
}

/**
 * Register the four settings. Call from the init hook.
 *
 * Client scope: they live in each user's own browser, so one player turning
 * on large text doesn't change the GM's screen.
 */
export function registerAccessibilitySettings() {
  const s = globalThis.game.settings;
  s.register(MODULE_ID, A11Y_SETTINGS.textSize, {
    name: "Text size",
    hint: "Makes the text and controls in Runes & Remnants windows bigger. Only changes your screen.",
    scope: "client",
    config: true,
    type: Number,
    choices: TEXT_SIZES,
    default: 100,
    onChange: refresh
  });
  s.register(MODULE_ID, A11Y_SETTINGS.highContrast, {
    name: "High contrast",
    hint: "Brighter text, solid backgrounds and heavier borders in Runes & Remnants windows. Only changes your screen.",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: refresh
  });
  s.register(MODULE_ID, A11Y_SETTINGS.readableFont, {
    name: "Readable font",
    hint: "Uses a plain font with wider letter and line spacing, which many people with dyslexia find easier to read. Only changes your screen.",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: refresh
  });
  s.register(MODULE_ID, A11Y_SETTINGS.reduceMotion, {
    name: "Reduce motion",
    hint: "Stops the sliding, pulsing and shimmering animations. They also stop if your computer's reduced-motion setting is on.",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: refresh
  });
}

/** Apply the saved settings once the page is ready. */
export function initAccessibility() {
  refresh();
}
