// =========================================================
// Spacing — nothing cut off, nothing hanging out, nothing on top of or
// touching anything else, in every panel state at three window widths.
//
// Born from a layout audit: the action bar sat flush on the workbench (its
// last row looked cut off under "Craft it"), the two action buttons touched,
// stacked checkboxes touched, and role groups were 37px apart inside a panel
// spaced at 4-8px. Overlaps are measured on what is actually visible, so a
// row scrolled out of sight behind a pinned bar does not count.
// =========================================================

import { test, expect } from "@playwright/test";
import { hubPage, rewardPage, fullReward, fullCrafter, fullCaster, HUB_WIDTH } from "./harness.js";

const T = [{ name: "Talon", dc: 10, id: "t1", stamped: true }];
const STATES = {
  harvest: { tab: "harvest" },
  gear: { tab: "crafting", recipe: "Dagger", crafter: fullCrafter(T) },
  gearEmpty: { tab: "crafting", crafter: null, crafterActor: null },
  wondrous: { tab: "crafting", recipe: "Wondrous item", crafter: fullCrafter(T) },
  alchemy: { tab: "crafting", mode: "alchemy", crafter: fullCrafter(), bench: ["Wild Sageroot", "Milkweed Seeds", "Dried Ephedra"] },
  bind: { tab: "enchanting", caster: fullCaster(), enchant: { itemId: "a1", enchantment: "Lifedrinker", remnantId: "r2", componentId: "c1" } },
  evolve: { tab: "enchanting", caster: fullCaster(), enchant: { mode: "evolve", spiritItemId: "w1" } }
};

function probe() {
  const app = document.querySelector(".app-window") ?? document.body;
  const frame = app.getBoundingClientRect();
  const out = { clipped: [], outside: [], overlap: [], tight: [] };
  const name = el => (el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "") + " \"" + (el.innerText || el.value || el.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 40) + "\"");
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const inScroller = el => { for (let p = el.parentElement; p && p !== app; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) return p; } return null; };
  for (const el of app.querySelectorAll("*")) {
    if (!visible(el) || el.closest(".rnr-sr-only")) continue;
    const s = getComputedStyle(el);
    const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if ((hasText || el.matches("input,button,select")) && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible") out.clipped.push(name(el) + " " + el.scrollWidth + ">" + el.clientWidth);
    if ((hasText || el.matches("input,button,select")) && el.scrollHeight > el.clientHeight + 2 && s.overflowY === "hidden" && !el.matches("input")) out.clipped.push("V " + name(el) + " " + el.scrollHeight + ">" + el.clientHeight);
    const r = el.getBoundingClientRect();
    if (!inScroller(el) && (r.right > frame.right + 1 || r.left < frame.left - 1)) out.outside.push(name(el) + " right=" + Math.round(r.right) + " frame=" + Math.round(frame.right));
  }
  const seen = el => { let r = el.getBoundingClientRect(); let L = r.left, T = r.top, R = r.right, B = r.bottom;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const st = getComputedStyle(p); if (st.overflowX !== "visible" || st.overflowY !== "visible") { const q = p.getBoundingClientRect(); L = Math.max(L, q.left); T = Math.max(T, q.top); R = Math.min(R, q.right); B = Math.min(B, q.bottom); } }
    return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T }; };
  const ctrls = [...app.querySelectorAll("button, input, select, .rnr-add, label.rnr-check")].filter(visible).filter(e => !e.closest(".rnr-pill")).filter(e => { const v = seen(e); return v.width > 1 && v.height > 1; });
  for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) {
    const a = ctrls[i], b = ctrls[j]; if (a.contains(b) || b.contains(a)) continue;
    const ra = seen(a), rb = seen(b);
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ix > 1 && iy > 1) out.overlap.push(name(a) + " X " + name(b));
    else {
      const gapX = Math.max(ra.left, rb.left) - Math.min(ra.right, rb.right), gapY = Math.max(ra.top, rb.top) - Math.min(ra.bottom, rb.bottom);
      const sameRow = iy > 4, sameCol = ix > 4;
      if ((sameRow && gapX >= 0 && gapX < 3) || (sameCol && gapY >= 0 && gapY < 3)) out.tight.push(name(a) + " | " + name(b) + " gap=" + Math.round(sameRow ? gapX : gapY));
    }
  }
  return out;
}

const WIDTHS = [HUB_WIDTH, 560, 420];

test.describe("spacing and clipping", () => {
  for (const [key, opts] of Object.entries(STATES)) {
    for (const w of WIDTHS) {
      test(`${key} at ${w}px`, async ({ page }) => {
        await page.setViewportSize({ width: w + 40, height: 900 });
        await page.setContent(hubPage(opts).replace(`width: ${HUB_WIDTH}px`, `width: ${w}px`));
        const found = await page.evaluate(probe);
        expect(found.clipped, "text cut off").toEqual([]);
        expect(found.outside, "hangs outside the window").toEqual([]);
        expect(found.overlap, "controls on top of each other").toEqual([]);
        expect(found.tight, "controls touching").toEqual([]);
      });
    }
  }

  test("the reward panel", async ({ page }) => {
    await page.setContent(rewardPage(fullReward()));
    const found = await page.evaluate(probe);
    expect(found).toEqual({ clipped: [], outside: [], overlap: [], tight: [] });
  });
});
