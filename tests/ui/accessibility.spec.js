// =========================================================
// Accessibility — text size, contrast, font and rarity-in-words
//
// Measured on the rendered page, not read from the stylesheet: contrast
// depends on every translucent layer under the text, and size on every rule
// that wins. Each check runs with the defaults and again with the per-user
// settings from src/ui/accessibility.js switched on.
// =========================================================

import { test, expect } from "@playwright/test";
import { hubPage, fullCrafter, fullCaster, rewardPage, fullReward } from "./harness.js";

const PAGES = [
  ["crafting",   () => hubPage({ tab: "crafting", crafter: fullCrafter() })],
  ["alchemy",    () => hubPage({ tab: "crafting", mode: "alchemy", crafter: fullCrafter() })],
  ["enchanting", () => hubPage({ tab: "enchanting", caster: fullCaster() })],
  ["harvest",    () => hubPage({ tab: "harvest" })],
  ["reward",     () => rewardPage(fullReward())]
];

/** Turn settings on the way applyAccessibility does: body classes and a variable. */
async function applySettings(page, { scale = 1, contrast = false, font = false } = {}) {
  await page.evaluate(({ scale, contrast, font }) => {
    document.body.classList.toggle("rnr-a11y-contrast", contrast);
    document.body.classList.toggle("rnr-a11y-font", font);
    if (scale !== 1) document.body.style.setProperty("--rnr-text-scale", String(scale));
  }, { scale, contrast, font });
}

/** Every visible piece of text: its size, and its contrast against what's really behind it. */
function measureText(page) {
  return page.evaluate(() => {
    const parse = c => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 1]; return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
    const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const mix = (top, a, under) => ({ r: top.r * a + under.r * (1 - a), g: top.g * a + under.g * (1 - a), b: top.b * a + under.b * (1 - a) });
    const groundOf = el => {
      const layers = [];
      for (let e = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c.a > 0) { layers.push(c); if (c.a >= 1) break; }
      }
      return layers.reverse().reduce((under, c) => mix(c, c.a, under), { r: 12, g: 12, b: 15 });
    };
    const out = [];
    const seen = new Set();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (!walk.currentNode.textContent.trim() || seen.has(el) || !el.offsetWidth) continue;
      if (el.closest(".rnr-sr-only")) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      const ground = groundOf(el);
      const fg = parse(cs.color);
      let opacity = 1;
      for (let e = el; e; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity);
      const seenColour = mix(mix(fg, fg.a, ground), opacity, ground);
      const [hi, lo] = [lum(seenColour), lum(ground)].sort((a, b) => b - a);
      const px = parseFloat(cs.fontSize);
      const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
      // Something deliberately dimmed (a locked tier, a disabled button) is
      // exempt from contrast minimums under WCAG 1.4.3, so it's measured but
      // not held to them.
      const inactive = opacity < 1 || Boolean(el.closest("[disabled], .rnr-tier-dim, .rnr-add-off"));
      out.push({ text: walk.currentNode.textContent.trim().slice(0, 30), cls: String(el.className).slice(0, 40),
                 px, ratio: (hi + 0.05) / (lo + 0.05), need: large ? 3 : 4.5, inactive, font: cs.fontFamily });
    }
    return out;
  });
}

/** Controls and labels whose text doesn't fit inside them. */
function clipped(page) {
  return page.evaluate(() => [...document.querySelectorAll("button, label, .rnr-reward-name, .rnr-reward-rarity, h2, h3, h4")]
    .filter(e => e.offsetWidth && getComputedStyle(e).overflow !== "visible" && e.scrollWidth > e.clientWidth + 1)
    .map(e => `${e.className || e.tagName}: "${e.textContent.trim().slice(0, 30)}"`));
}

for (const [name, make] of PAGES) {
  test.describe(`${name}`, () => {
    test("no text is smaller than 12px", async ({ page }) => {
      await page.setContent(make());
      const small = (await measureText(page)).filter(t => t.px < 12);
      expect(small.map(t => `${t.px}px .${t.cls} "${t.text}"`)).toEqual([]);
    });

    test("all active text clears WCAG AA contrast", async ({ page }) => {
      await page.setContent(make());
      const low = (await measureText(page)).filter(t => !t.inactive && t.ratio < t.need);
      expect(low.map(t => `${t.ratio.toFixed(2)} .${t.cls} "${t.text}"`)).toEqual([]);
    });

    test("high contrast raises all active text to 7:1 (WCAG AAA)", async ({ page }) => {
      await page.setContent(make());
      await applySettings(page, { contrast: true });
      const low = (await measureText(page)).filter(t => !t.inactive && t.ratio < 7);
      expect(low.map(t => `${t.ratio.toFixed(2)} .${t.cls} "${t.text}"`)).toEqual([]);
    });

    test("the largest text size makes text bigger without clipping any of it", async ({ page }) => {
      await page.setContent(make());
      const before = (await measureText(page)).map(t => t.px);
      await applySettings(page, { scale: 1.3, font: true });
      const after = (await measureText(page)).map(t => t.px);
      expect(Math.min(...after)).toBeGreaterThan(Math.min(...before));
      expect(await clipped(page)).toEqual([]);
    });

    test("the readable font replaces the theme font everywhere", async ({ page }) => {
      await page.setContent(make());
      await applySettings(page, { font: true });
      const fonts = new Set((await measureText(page)).map(t => t.font.split(",")[0].replace(/"/g, "").trim()));
      expect([...fonts]).toEqual(["Verdana"]);
    });
  });
}

test("each reward tile says its rarity in words, not only by colour", async ({ page }) => {
  await page.setContent(rewardPage(fullReward()));
  const slots = page.locator(".rnr-reward-slot:not(.rnr-reward-lost)");
  const n = await slots.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    await expect(slots.nth(i).locator(".rnr-reward-rarity")).toHaveText(/^(Common|Uncommon|Rare|Very rare|Legendary|Artifact)$/);
  }
});
