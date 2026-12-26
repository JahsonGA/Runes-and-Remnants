import { describe, it, expect, vi, afterEach } from "vitest";

// RnrWindow picks ApplicationV2 where Foundry has it and V1 on v11. These run
// it against small stand-ins for Foundry's classes, plus the scroll keeping
// it does itself because V2's own only remembers the first match.

class FakeV2 {
  constructor(options) { this.options = options; }
  _attachPartListeners() {}
  _preSyncPartState() {}
  _syncPartState() {}
  bringToFront() { this.fronted = true; }
}
const fakeMixin = Base => class HandlebarsApplication extends Base {};

class FakeV1 {
  static get defaultOptions() { return { classes: [] }; }
}

async function load({ v2 }) {
  vi.resetModules();
  globalThis.jQuery = el => ({ jq: true, el });
  globalThis.Application = FakeV1;
  globalThis.ui = { windows: {} };
  globalThis.foundry = {
    utils: { mergeObject: (a, b) => ({ ...a, ...b, window: { ...a.window, ...b?.window }, position: { ...a.position, ...b?.position } }) },
    applications: v2
      ? { api: { ApplicationV2: FakeV2, HandlebarsApplicationMixin: fakeMixin }, instances: new Map() }
      : {}
  };
  return import("../src/ui/window.js");
}

const SPEC = {
  id: "rnr-test", title: "Test", template: "t.html", width: 760, height: 720,
  resizable: true, scrollY: [".a", ".b"], classes: ["rnr-harvest", "grimdark"]
};

afterEach(() => {
  delete globalThis.jQuery; delete globalThis.Application;
  delete globalThis.ui; delete globalThis.foundry;
});

describe("RnrWindow on ApplicationV2", () => {
  it("is built on the Handlebars mixin over ApplicationV2", async () => {
    const { RnrWindow } = await load({ v2: true });
    expect(new RnrWindow()).toBeInstanceOf(FakeV2);
  });

  it("turns RNR_WINDOW into V2 options and one template part", async () => {
    const { RnrWindow } = await load({ v2: true });
    class Hub extends RnrWindow { static RNR_WINDOW = SPEC; }
    const o = new Hub().options;
    expect(o.id).toBe("rnr-test");
    expect(o.classes).toEqual(["rnr-harvest", "grimdark"]);
    expect(o.window).toMatchObject({ title: "Test", resizable: true });
    expect(o.position).toMatchObject({ width: 760, height: 720 });
    expect(Hub.PARTS).toEqual({ body: { template: "t.html" } });
  });

  it("runs getData for the context and activateListeners on each new part", async () => {
    const { RnrWindow } = await load({ v2: true });
    const seen = [];
    class Hub extends RnrWindow {
      static RNR_WINDOW = SPEC;
      async getData() { return { hello: 1 }; }
      activateListeners(html) { seen.push(html); }
    }
    const hub = new Hub();
    expect(await hub._prepareContext({})).toEqual({ hello: 1 });
    const part = { id: "part" };
    hub._attachPartListeners("body", part, {});
    expect(seen).toEqual([{ jq: true, el: part }]);
  });

  it("keeps bringToTop for callers written against V1", async () => {
    const { RnrWindow } = await load({ v2: true });
    const w = new RnrWindow();
    w.bringToTop();
    expect(w.fronted).toBe(true);
  });
});

describe("RnrWindow on V1 (Foundry v11)", () => {
  it("extends Application and turns RNR_WINDOW into defaultOptions", async () => {
    const { RnrWindow } = await load({ v2: false });
    class Hub extends RnrWindow { static RNR_WINDOW = SPEC; }
    expect(new Hub()).toBeInstanceOf(FakeV1);
    expect(Hub.defaultOptions).toMatchObject({
      id: "rnr-test", title: "Test", template: "t.html", width: 760, height: 720,
      resizable: true, scrollY: [".a", ".b"], classes: ["rnr-harvest", "grimdark"]
    });
  });
});

describe("openWindows", () => {
  it("lists V1 and V2 windows together, once each", async () => {
    const { openWindows } = await load({ v2: true });
    const a = { n: "v1" }, b = { n: "v2" };
    ui.windows = { 1: a };
    foundry.applications.instances.set("x", b);
    foundry.applications.instances.set("y", a);
    expect(openWindows()).toEqual([a, b]);
  });
});

describe("scroll keeping", () => {
  // Stand-in for a part element: querySelectorAll by selector.
  const root = map => ({ querySelectorAll: sel => map[sel] ?? [] });

  it("saves and restores every match, not just the first", async () => {
    const { saveScroll, restoreScroll } = await load({ v2: true });
    const before = root({
      ".a": [{ scrollTop: 10, scrollLeft: 0 }],
      ".b": [{ scrollTop: 20, scrollLeft: 0 }, { scrollTop: 30, scrollLeft: 5 }]
    });
    const saved = saveScroll(before, [".a", ".b"]);

    const after = root({
      ".a": [{ scrollTop: 0, scrollLeft: 0 }],
      ".b": [{ scrollTop: 0, scrollLeft: 0 }, { scrollTop: 0, scrollLeft: 0 }]
    });
    restoreScroll(after, [".a", ".b"], saved);
    const b = after.querySelectorAll(".b");
    expect(after.querySelectorAll(".a")[0].scrollTop).toBe(10);
    expect([b[0].scrollTop, b[1].scrollTop, b[1].scrollLeft]).toEqual([20, 30, 5]);
  });

  it("skips regions that are gone after the render", async () => {
    const { saveScroll, restoreScroll } = await load({ v2: true });
    const saved = saveScroll(root({ ".b": [{ scrollTop: 20 }, { scrollTop: 30 }] }), [".b"]);
    const after = root({ ".b": [{ scrollTop: 0 }] });
    expect(() => restoreScroll(after, [".b"], saved)).not.toThrow();
    expect(after.querySelectorAll(".b")[0].scrollTop).toBe(20);
  });
});
