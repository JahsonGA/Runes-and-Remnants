import { describe, it, expect, beforeEach, vi } from "vitest";

// The reward panel moved to ApplicationV2 with V1 kept for Foundry v11. This
// runs both against small stand-ins for Foundry's classes: which one is
// picked, that the caller's promise resolves exactly once however the panel
// is closed, and that the hub hook comes off with it.

function fakeHooks() {
  const events = {};
  return {
    events,
    on: (name, fn) => { (events[name] ??= []).push(fn); },
    off: (name, fn) => { events[name] = (events[name] ?? []).filter(f => f !== fn); },
    call: name => (events[name] ?? []).forEach(f => f())
  };
}

class FakeV2 {
  constructor() { this.rendered = false; this.fronted = 0; }
  render() { this.rendered = true; FakeV2.last = this; return this; }
  async close(options) { this.rendered = false; this._onClose(options); return this; }
  _onClose() {}
  bringToFront() { this.fronted++; }
}
const fakeMixin = Base => class extends Base {};

class FakeV1 {
  static get defaultOptions() { return {}; }
  constructor() { this.rendered = false; this.fronted = 0; }
  render() { this.rendered = true; FakeV1.last = this; return this; }
  async close() { this.rendered = false; return this; }
  activateListeners() {}
  bringToTop() { this.fronted++; }
}

async function load({ v2 }) {
  vi.resetModules();
  globalThis.Hooks = fakeHooks();
  globalThis.Application = FakeV1;
  globalThis.foundry = {
    utils: { mergeObject: (a, b) => ({ ...a, ...b }) },
    applications: v2 ? { api: { ApplicationV2: FakeV2, HandlebarsApplicationMixin: fakeMixin } } : {}
  };
  return import("../src/ui/reward-panel.js");
}

describe("reward panel", () => {
  beforeEach(() => { FakeV2.last = null; FakeV1.last = null; });

  it("uses ApplicationV2 where Foundry has it", async () => {
    const mod = await load({ v2: true });
    expect(mod.rewardPanelClass().name).toBe("RewardPanelV2");
  });

  it("falls back to V1 on Foundry v11", async () => {
    const mod = await load({ v2: false });
    expect(mod.rewardPanelClass().name).toBe("RewardPanelV1");
  });

  for (const v2 of [true, false]) {
    const label = v2 ? "V2" : "V1";
    const last = () => (v2 ? FakeV2.last : FakeV1.last);

    it(`${label}: resolves once when closed, and takes its hub hook with it`, async () => {
      const mod = await load({ v2 });
      let resolved = 0;
      const done = mod.RewardPanel.show({ title: "Crafted", items: [] }).then(() => resolved++);
      expect(Hooks.events.renderRunesHub).toHaveLength(1);

      await last().close();
      await last().close();   // a second close must not resolve twice
      await done;
      expect(resolved).toBe(1);
      expect(Hooks.events.renderRunesHub).toHaveLength(0);
    });

    it(`${label}: comes back to the front when the hub re-renders`, async () => {
      const mod = await load({ v2 });
      mod.RewardPanel.show({ title: "Crafted", items: [] });
      Hooks.call("renderRunesHub");
      expect(last().fronted).toBe(1);
    });
  }
});
