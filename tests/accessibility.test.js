import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  applyAccessibility, readAccessibility, registerAccessibilitySettings,
  A11Y_SETTINGS, A11Y_CLASSES, TEXT_SIZES, MODULE_ID
} from "../src/ui/accessibility.js";
import { prefersReducedMotion } from "../src/ui/qol.js";

/** Just enough of an element: a class list and inline style properties. */
function fakeElement() {
  const classes = new Set();
  const props = new Map();
  return {
    classList: {
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
      contains: c => classes.has(c)
    },
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: k => props.delete(k) },
    classes, props
  };
}

describe("applyAccessibility", () => {
  it("adds a body class for each setting that is on, and removes it when off", () => {
    const el = fakeElement();
    applyAccessibility(el, { highContrast: true, readableFont: true, reduceMotion: true });
    expect([...el.classes].sort()).toEqual(Object.values(A11Y_CLASSES).sort());
    applyAccessibility(el, { highContrast: false, readableFont: false, reduceMotion: false });
    expect(el.classes.size).toBe(0);
  });

  it("sets the text scale for a larger size and clears it at normal size", () => {
    const el = fakeElement();
    applyAccessibility(el, { textSize: 130 });
    expect(el.props.get("--rnr-text-scale")).toBe("1.3");
    applyAccessibility(el, { textSize: 100 });
    expect(el.props.has("--rnr-text-scale")).toBe(false);
  });

  it("treats an unknown text size as normal rather than scaling by it", () => {
    const el = fakeElement();
    applyAccessibility(el, { textSize: 400 });
    expect(el.props.has("--rnr-text-scale")).toBe(false);
  });

  it("does nothing without an element", () => {
    expect(() => applyAccessibility(null, { highContrast: true })).not.toThrow();
  });
});

describe("the settings", () => {
  let registered;
  beforeEach(() => {
    registered = new Map();
    globalThis.game = { settings: {
      register: (mod, key, cfg) => registered.set(`${mod}.${key}`, cfg),
      get: (mod, key) => registered.get(`${mod}.${key}`)?.default
    } };
  });
  afterEach(() => { delete globalThis.game; });

  it("registers all four, per user (client scope), shown in the settings menu", () => {
    registerAccessibilitySettings();
    for (const key of Object.values(A11Y_SETTINGS)) {
      const cfg = registered.get(`${MODULE_ID}.${key}`);
      expect(cfg, key).toBeTruthy();
      expect(cfg.scope).toBe("client");
      expect(cfg.config).toBe(true);
      expect(typeof cfg.onChange).toBe("function");
    }
  });

  it("defaults to normal text with every option off, so nobody's screen changes unasked", () => {
    registerAccessibilitySettings();
    expect(readAccessibility()).toEqual({ textSize: 100, highContrast: false, readableFont: false, reduceMotion: false });
    expect(registered.get(`${MODULE_ID}.${A11Y_SETTINGS.textSize}`).choices).toEqual(TEXT_SIZES);
  });

  it("reads nothing, rather than throwing, before the settings exist", () => {
    globalThis.game.settings.get = () => { throw new Error("not registered"); };
    expect(readAccessibility()).toEqual({ textSize: undefined, highContrast: undefined, readableFont: undefined, reduceMotion: undefined });
  });
});

describe("Reduce motion", () => {
  it("counts as reduced motion even when the operating system setting is off", () => {
    const body = fakeElement();
    const win = { document: { body }, matchMedia: () => ({ matches: false }) };
    expect(prefersReducedMotion(win)).toBe(false);
    applyAccessibility(body, { reduceMotion: true });
    expect(prefersReducedMotion(win)).toBe(true);
  });
});
