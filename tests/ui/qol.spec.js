// =========================================================
// QoL motion — the gliding pill, the tab underline, progress buttons and the
// harvest skeleton, checked in a real browser with the real stylesheet.
// =========================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { hubPage, fullCrafter } from "./harness.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// The module as a classic script, so the page can call it.
const QOL = fs.readFileSync(path.join(ROOT, "src/ui/qol.js"), "utf8")
  .replace(/^export /gm, "")
  + "\nwindow.qol = { runWithProgress, glidePill, resetGlide };";

async function load(page, opts) {
  await page.setContent(hubPage(opts));
  await page.addScriptTag({ content: QOL });
}

const box = (page, sel) => page.locator(sel).first().boundingBox();

test.describe("QoL motion", () => {
  test("a mode switch has one pill under the chosen segment, and it glides", async ({ page }) => {
    await load(page, { tab: "crafting", crafter: fullCrafter() });
    const group = '[data-glide="craft-mode"]';
    await page.evaluate(g => window.qol.glidePill(document.querySelector(g), "t"), group);

    await expect(page.locator(`${group} > .rnr-pill`)).toHaveCount(1);
    const gear = await box(page, `${group} [data-mode="manufacturing"]`);
    const pill = await box(page, `${group} > .rnr-pill`);
    expect(Math.abs(pill.x - gear.x)).toBeLessThan(2);
    expect(Math.abs(pill.width - gear.width)).toBeLessThan(2);

    // Choose Alchemy the way a re-render would, then glide.
    await page.evaluate(g => {
      const el = document.querySelector(g);
      el.querySelector(".active").classList.remove("active");
      el.querySelector('[data-mode="alchemy"]').classList.add("active");
      window.qol.glidePill(el, "t");
    }, group);
    await expect(page.locator(`${group} > .rnr-pill`)).toHaveClass(/rnr-pill-moving/);
    await page.waitForTimeout(300);
    const alchemy = await box(page, `${group} [data-mode="alchemy"]`);
    const moved = await box(page, `${group} > .rnr-pill`);
    expect(Math.abs(moved.x - alchemy.x)).toBeLessThan(2);
  });

  test("the modes say which one is pressed", async ({ page }) => {
    await load(page, { tab: "crafting", crafter: fullCrafter() });
    await expect(page.locator('[data-mode="manufacturing"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-mode="alchemy"]')).toHaveAttribute("aria-pressed", "false");
  });

  test("the tab rail has one underline along the active tab's foot", async ({ page }) => {
    await load(page, { tab: "crafting", crafter: fullCrafter() });
    await page.evaluate(() => window.qol.glidePill(document.querySelector(".rnr-tabs"), "tabs",
      { active: ".rnr-tab.active", underline: true }));
    const tab = await box(page, ".rnr-tab.active");
    const line = await box(page, ".rnr-tabs > .rnr-pill-underline");
    expect(line.height).toBeLessThanOrEqual(2);
    expect(Math.abs(line.x - tab.x)).toBeLessThan(2);
    expect(Math.abs((line.y + line.height) - (tab.y + tab.height))).toBeLessThan(2);
  });

  test("a busy button fills, ignores a second click, then finishes green", async ({ page }) => {
    await load(page, { tab: "crafting", recipe: "Dagger", crafter: fullCrafter([{ name: "Talon", dc: 10, id: "t1", stamped: true }]) });
    const go = page.locator(".rnr-craft-go").first();
    await expect(go).toBeVisible();

    const runs = await page.evaluate(async () => {
      const b = document.querySelector(".rnr-craft-go");
      let calls = 0;
      const task = () => new Promise(r => { calls++; setTimeout(() => r({ success: true }), 200); });
      const first = window.qol.runWithProgress(b, task, { wait: async () => {} });
      const busy = b.classList.contains("rnr-progress") && b.getAttribute("aria-busy") === "true";
      await window.qol.runWithProgress(b, task);          // ignored while busy
      await first;
      return { calls, busy, ok: b.classList.contains("rnr-progress-ok"), stillBusy: b.hasAttribute("aria-busy") };
    });
    expect(runs).toEqual({ calls: 1, busy: true, ok: true, stillBusy: false });
  });

  test("a request sent to the GM finishes without a colour", async ({ page }) => {
    await load(page, { tab: "crafting", recipe: "Dagger", crafter: fullCrafter([{ name: "Talon", dc: 10, id: "t1", stamped: true }]) });
    const cls = await page.evaluate(async () => {
      const b = document.querySelector(".rnr-craft-go");
      await window.qol.runWithProgress(b, async () => null, { wait: async () => {} });
      return b.className;
    });
    expect(cls).toContain("rnr-progress-done");
    expect(cls).not.toMatch(/rnr-progress-(ok|fail)/);
  });

  test("the primary action is not Foundry's light grey", async ({ page }) => {
    await load(page, { tab: "crafting", recipe: "Dagger", crafter: fullCrafter([{ name: "Talon", dc: 10, id: "t1", stamped: true }]) });
    const bg = await page.locator(".rnr-craft-go").first().evaluate(el => getComputedStyle(el).backgroundColor);
    const [r, g, b] = bg.match(/\d+/g).map(Number);
    expect((r + g + b) / 3, `background ${bg} is too light`).toBeLessThan(120);
  });
});
