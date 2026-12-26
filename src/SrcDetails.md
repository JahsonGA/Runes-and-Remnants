# Src Details

Source root for the Runes & Remnants module. All gameplay code lives here; the
Foundry entry point itself is [`index.js`](../index.js) at the project root.

## Structure

| Path | Purpose |
|---|---|
| [`hub/`](hub/HubDetails.md) | The hub shell — tab rail over the three systems |
| [`harvest/`](harvest/HarvestDetails.md) | The Harvest System — UI application and pure game logic |
| [`craft/`](craft/CraftDetails.md) | Manufacturing and Alchemy — recipes, DC maths, panel controller |
| [`ui/`](ui/) | Shared UI glue — the confirmation dialog, version-shimmed |
| [`enchant/`](enchant/EnchantDetails.md) | Binding remnants into items — rarity ladder, flaws, panel controller |
| [`data/`](data/DataDetails.md) | Static game data tables (creature type → materials) |
| [`api.js`](api.js) | The public API on `game.modules.get("runes-and-remnants").api`, announced on the `runesAndRemnants.ready` hook |
| [`registry.js`](registry.js) | `createRegistry()` — shipped content plus what others register, filed by owner |

## Extending the module

Macros, homebrew and expansion modules add content through the API rather than
by editing `data/`:

```js
Hooks.once("runesAndRemnants.ready", (api) => {
  if (!api.version.startsWith("2.")) return;            // major = breaking
  api.register.recipes([...], { source: "My Expansion" });

  // API 1.1+: creature harvest tables
  api.register.harvestTables([
    { type: "shadowborn", skill: "Arcana", pack: "my-expansion.harvest-items",
      tiers: [{ dc: 10, items: ["Umbral Ichor"] }, { dc: 20, items: ["Shade Heart"] }] },
    { type: "beast", tiers: [{ dc: 5, items: ["Whisker"] }] }   // extends beast
  ], { source: "My Expansion" });

  // API 2.1+: alchemy ingredients, with the mechanics that make them brew
  api.register.alchemyIngredients([
    { name: "Moonvetch", role: "potion-effect", rarity: "uncommon", dc: 2,
      terrain: ["Forest"], effect: "Heals 1d8 + the Alchemy modifier.",
      formula: { kind: "heal", count: 1, die: 8, mod: true },
      remedyName: "Moonvetch Poultice" }
  ], { source: "My Expansion" });

  // API 2.1+: brew rules, for mechanics the core doesn't have
  api.register.brewRules([{
    name: "my-rule",
    compose(effect, { base, modifiers, alchemyMod }) { /* change the brew; keep state on effect.extra */ },
    describe(parts, effect) { /* change the description lines */ },
    item(data, effect) { /* change the granted item */ }
  }], { source: "My Expansion" });
});
// later, to take it back out:
api.unregister.recipes("My Expansion");
```

Registered entries replace shipped ones of the same name. Each is filed under
an owner (default: its `source`), and `unregister` clears only that owner, so
the GM's compendium re-scan and an expansion never remove each other's
content.

Alchemy ingredients use the shipped ingredient fields (`effect` is the prose)
plus `formula` (the EFFECT_FORMULA shape), `transform` (the
MODIFIER_TRANSFORM shape), `remedyName` and `srdItem`. Brew rules run in
registration order; each hook may change its value in place or return a new
one, and a rule that throws is skipped with a warning. State a rule keeps on
`effect.extra` is part of the brew's signature, so brews that differ there
don't stack. Content types still to come are listed in the
[roadmap, Phase 7](../docs/ROADMAP.md).

## Architectural rule

The module maintains a hard split between **pure logic** and **Foundry API calls**:

- `harvest/logic.js` — no Foundry globals at module scope. Every export is
  importable and testable under plain Node/Vitest. This is what lets
  [`tests/`](../tests/TestDetails.md) run without a Foundry runtime.
- `harvest/menu.js` — owns all Foundry interaction (`Application`, `game.packs`,
  `ChatMessage`, `canvas`, token documents).

`logic.js` does reference the Foundry `Roll` global *inside* the roll helper
functions (`rollSkillCheck`, `rollAssessment`, `rollCarving`). Those specific
functions are not unit-tested for that reason; everything around them is.

When adding a system (crafting, runes), follow the same shape: a `logic.js` of
pure functions plus a `menu.js`/application that calls into it.

## Data flow

```
index.js  (Token HUD hook, scene control, socket listener, settings)
   │
   └─► RunesHub (src/hub/hub.js)  ── extends ──► HarvestMenu (src/harvest/menu.js)
          │
          ├─► getHarvestOptions()      ─► src/data/harvest-table.js
          ├─► getEssenceByCR()         ─┐
          ├─► buildHarvestList()       ─┼─► src/harvest/logic.js
          ├─► resolveHarvest()         ─┤
          ├─► computeHelperBonus()     ─┤
          ├─► rollAssessment/rollCarving┤
          ├─► harvestOutcome()         ─┘
          │
          ├─► game.packs "runes-and-remnants.harvest-items"
          │       └─► packs/harvest-items.db
          │
          └─► templates/hub.html + templates/panels/*  +  styles/module.css
```

## Related

- [Harvest module details](harvest/HarvestDetails.md)
- [Data tables](data/DataDetails.md)
- [Roadmap](../docs/ROADMAP.md) — why the DC model looks the way it does
