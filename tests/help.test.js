import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { applyHoverHelp, isOurs, openingTab, registerHelpSettings, HELP_SETTINGS, OPENING_TABS, MODULE_ID }
  from "../src/ui/help.js";

/** A small stand-in for a DOM element: attributes, text, children and matches(). */
function el(tag, { attrs = {}, text = "", cls = [], children = [] } = {}) {
  const a = new Map(Object.entries(attrs));
  const node = {
    tag, cls, children, textContent: text + children.map(c => c.textContent).join(""),
    getAttribute: k => (a.has(k) ? a.get(k) : null),
    setAttribute: (k, v) => a.set(k, String(v)),
    removeAttribute: k => a.delete(k),
    hasAttribute: k => a.has(k),
    matches: sel => sel === "[title]" ? a.has("title") : cls.some(c => sel === `.${c}`),
    querySelectorAll: sel => all(node).slice(1).filter(n => n.matches(sel)),
    querySelector: sel => all(node).slice(1).find(n => n.matches(sel)) ?? null,
    attrs: a
  };
  return node;
}
const all = n => [n, ...n.children.flatMap(all)];

describe("applyHoverHelp", () => {
  it("turns each title into a Foundry tooltip and drops the native one", () => {
    const button = el("button", { attrs: { title: "Empty the harvest list" }, text: "Clear" });
    const root = el("div", { children: [button] });
    applyHoverHelp(root, true);
    expect(button.attrs.get("data-tooltip")).toBe("Empty the harvest list");
    expect(button.hasAttribute("title")).toBe(false);
  });

  it("names an icon-only control after its hover text, so screen readers can too", () => {
    const x = el("button", { attrs: { title: "Take this part off the list" }, text: "✕" });
    applyHoverHelp(el("div", { children: [x] }), true);
    expect(x.attrs.get("aria-label")).toBe("Take this part off the list");
  });

  it("leaves a control that has its own words, or its own name, alone", () => {
    const worded = el("button", { attrs: { title: "Roll it" }, text: "Start Harvest" });
    const named = el("button", { attrs: { title: "Remove", "aria-label": "Remove Ape" }, text: "✕" });
    applyHoverHelp(el("div", { children: [worded, named] }), true);
    expect(worded.hasAttribute("aria-label")).toBe(false);
    expect(named.attrs.get("aria-label")).toBe("Remove Ape");
  });

  it("with hover help off, shows no tooltip but still names icon-only controls", () => {
    const x = el("button", { attrs: { title: "Move up" }, text: "▲" });
    applyHoverHelp(el("div", { children: [x] }), false);
    expect(x.hasAttribute("data-tooltip")).toBe(false);
    expect(x.hasAttribute("title")).toBe(false);
    expect(x.attrs.get("aria-label")).toBe("Move up");
  });

  it("does nothing without an element", () => {
    expect(applyHoverHelp(null)).toBe(0);
  });
});

describe("isOurs", () => {
  it("recognises the module's windows and chat cards, and nothing else", () => {
    expect(isOurs(el("div", { cls: ["rnr-harvest"] }))).toBe(true);
    expect(isOurs(el("div", { children: [el("div", { cls: ["rnr-harvest-summary"] })] }))).toBe(true);
    expect(isOurs(el("div", { cls: ["sheet"] }))).toBe(false);
  });
});

describe("the help settings", () => {
  let registered, menus, values;
  beforeEach(() => {
    registered = new Map(); menus = new Map(); values = new Map();
    globalThis.game = { settings: {
      register: (m, k, cfg) => registered.set(k, cfg),
      registerMenu: (m, k, cfg) => menus.set(k, cfg),
      get: (m, k) => (values.has(k) ? values.get(k) : registered.get(k)?.default)
    } };
  });
  afterEach(() => { delete globalThis.game; });

  it("registers the guide button and three per-user settings", () => {
    registerHelpSettings();
    expect(menus.get(HELP_SETTINGS.guideMenu)?.label).toBe("Open the guide");
    expect(menus.get(HELP_SETTINGS.guideMenu)?.restricted).toBe(false);
    for (const key of [HELP_SETTINGS.hoverHelp, HELP_SETTINGS.openingTab, HELP_SETTINGS.welcome]) {
      expect(registered.get(key)?.scope, key).toBe("client");
      expect(registered.get(key)?.config, key).toBe(true);
    }
    expect(registered.get(HELP_SETTINGS.hoverHelp).default).toBe(true);
    expect(registered.get(HELP_SETTINGS.openingTab).choices).toEqual(OPENING_TABS);
  });

  it("opens the hub on the chosen tab, and on Harvest if the choice is unknown", () => {
    registerHelpSettings();
    expect(openingTab()).toBe("harvest");
    values.set(HELP_SETTINGS.openingTab, "enchanting");
    expect(openingTab()).toBe("enchanting");
    values.set(HELP_SETTINGS.openingTab, "nonsense");
    expect(openingTab()).toBe("harvest");
  });
});
