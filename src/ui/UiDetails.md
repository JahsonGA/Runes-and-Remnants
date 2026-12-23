# UI Details

Shared UI glue that no single system owns.

| File | Purpose |
|---|---|
| [`confirm.js`](confirm.js) | The "are you sure" dialog, and the setting that turns it off |
| [`reward.js`](reward.js) | What a reward panel shows. Pure |
| [`reward-panel.js`](reward-panel.js) | The window that renders it (ApplicationV2 from Foundry v12, V1 on v11), plus showRewardToOwner |
| [`reward-broadcast.js`](reward-broadcast.js) | Who a reward is addressed to. Pure |
| [`summary-card.js`](summary-card.js) | The shared chat card for "what just happened": heading, facts, roll line, one table, outcome, notes. Pure and HTML-escaped; styled by the `.rnr-harvest-summary` rules. Crafting, brewing and enchanting all post through it, so they read like the Harvest Summary |
| [`labels.js`](labels.js) | Words for dnd5e keys: ability names, sizes, fractional CR, rarity, hours. Pure |
| [`window.js`](window.js) | `RnrWindow`, the base of the hub and harvest menu: ApplicationV2 from Foundry v12, V1 on v11. Subclasses give `RNR_WINDOW`, `getData` and `activateListeners`; on V2 every match of each scroll selector keeps its position, as V1's `scrollY` did. Also `openWindows()` across both registries |
| [`help.js`](help.js) | Hover help (every `title` in an R&R window becomes a Foundry tooltip, and icon-only controls get it as their accessible name), the Opening tab and getting-started settings, and the Open the guide button. `applyHoverHelp` is pure and tested |
| [`accessibility.js`](accessibility.js) | The four per-user accessibility settings (text size, high contrast, readable font, reduce motion). Each becomes a class or the `--rnr-text-scale` variable on `<body>`; the CSS is under "ACCESSIBILITY" at the end of module.css |
| [`qol.js`](qol.js) | The motion details that need script: `runWithProgress` (busy button fill, green/red/neutral finish) and `glidePill` (sliding mode highlight and tab underline that survive a re-render). The CSS-only ones live under "QoL motion" in module.css |

---

## Why this folder exists

Crafting and Enchanting both spend things that cannot be got back without
another hunt. Both need to ask first, and both need the same answer to the
same awkward question: **which dialog API is available?**

v13 introduced `foundry.applications.api.DialogV2` and deprecated the old
`Dialog`; v11 and v12 have only `Dialog`. Feature-detecting once, here, keeps
a single build working across all four versions and keeps that choice out of
every caller.

```js
const agreed = await confirmSpend({
  title: "Craft Half Plate?",
  content: summaryToHtml(summary),
  confirmLabel: "Craft it"
});
if (!agreed) return;
```

## Rules it holds to

**Closing the window is a refusal.** Never a silent yes. The v11/v12 path
resolves `false` from its `close` handler, and the v13 path passes
`rejectClose: false` and catches, so an unanswered dialog can never be
mistaken for consent.

**A world can turn it off.** `confirmSpend` returns `true` without asking when
the GM has disabled confirmations — a table that crafts constantly should not
click twice forever. The setting is registered from `index.js` at init.

**Asking is the safe default.** `wantsConfirmation` returns `true` when the
setting cannot be read at all — before registration, or outside a game. The
failure mode of asking too often is mild; the failure mode of silently
spending a Deific remnant is not.

## What it does not do

It builds no content. What a dialog *says* — the materials, the cost, the time
— comes from [`src/craft/summary.js`](../craft/summary.js), which is pure and
tested. This file only decides how to put a string on screen and how to read
the answer back.

## Related

- [Craft](../craft/CraftDetails.md) — builds the summaries this shows
- [Enchant](../enchant/EnchantDetails.md) — the one-way remnant door uses it too
- [Source root](../SrcDetails.md)
