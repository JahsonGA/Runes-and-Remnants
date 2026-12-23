# Runes and Remnants  
*A Foundry VTT module inspired by Heliana’s Guide to Monster Hunting and the legacy of Ancestral Weapons.*

![FoundryVTT](https://img.shields.io/badge/FoundryVTT-v11--v14-success?style=flat-square)
![License: MPL-2.0](https://img.shields.io/badge/License-MPL--2.0-green.svg?style=flat-square)
![CI](https://img.shields.io/github/actions/workflow/status/JahsonGA/Runes-and-Remnants/ci.yml?label=CI&style=flat-square)
![Stable release](https://img.shields.io/github/v/release/JahsonGA/Runes-and-Remnants?label=stable&style=flat-square)
![Beta release](https://img.shields.io/github/v/release/JahsonGA/Runes-and-Remnants?include_prereleases&label=beta&color=orange&style=flat-square)

---

## Overview
**Runes and Remnants** introduces a modular **monster harvesting** and **upgradable weapon** system for Foundry VTT.  
Game Masters and players can harvest slain creatures using a **streamlined, grimdark Harvest Menu** that automates rolls, helper bonuses, and loot generation.

Inspired by *Heliana’s Guide to Monster Hunting* and *Ancestral Weapons*, this module forms the foundation of a complete **Rynok-style monster hunting and forging system**, designed for flexibility and future expansions.

The loop is **Kill → Harvest → Craft → Enchant → Evolve**. A single **Runes Hub** window holds the Harvest, Crafting and Enchanting tabs. Crafting covers manufactured gear and alchemy (potions and brews), enchanting binds a remnant to an item, and every craft, brew and binding posts a summary card to chat in the same layout as the Harvest Summary. A reward panel shows what each action yielded. Ancestral-weapon spirit points are in progress.

---

## Harvest Menu
### Core Features
- Right-click a slain creature’s **token** → select the **cleaver icon** to open the **Harvest Menu**.
- Automatically detects:
  - Target creature’s **name**, **CR**, **Type**, and **token portrait**.
  - Corresponding **loot and materials** from the `runes-and-remnants.harvest-items` compendium.
- Assign actor roles dynamically:
  - **Assessor** — evaluates the creature (Int-based check).
  - **Harvester** — extracts components (Dex-based check).
  - **Helpers** — assist with harvesting (bonus based on proficiency).
- Helpers have a **size-based limit** (e.g., 2 for Medium, 4 for Large, etc.).
- Results broadcast to **chat** with rolls, bonuses, and total outcomes.
- Optional **Item Piles integration**: drop harvested items directly onto the map.

### Role Rules & Conditions
- The same actor **can** be both Assessor and Harvester.  
  → Doing so incurs **disadvantage** on both rolls, automatically applied.
- A warning appears in the UI and chat log if this occurs.
- An actor assigned as either Assessor or Harvester **cannot also be a Helper**.
- Each role includes **inline portrait icons** and **remove buttons** for clarity.

---

## Automation Logic
### Behind the Scenes
- Rolls use the appropriate 5e skill based on **creature type**:
  - e.g., `Survival` for Beasts, `Arcana` for Aberrations, `Medicine` for Undead, etc.
- The Assessor and Harvester each roll, and their **combined total** (plus helper
  bonus) determines how much of the creature's material table is unlocked:

  ```
  assessment (1d20 + INT + prof) + carving (1d20 + DEX + prof) + helper bonus
  ```

- Materials are gated by **flat DCs — 20 / 30 / 40** — defined per creature type
  in `src/data/harvest-table.js`. Tiers are additive: meeting DC 30 also grants
  the DC 20 materials.
- **Essence** is gated separately by a **CR-scaled DC** (25 → 50) from
  `ESSENCE_TABLE`. This is where creature difficulty is expressed; the material
  tiers themselves are deliberately flat.
- Each helper adds a **partial or full proficiency** bonus (capped by creature size).
- Outcome is derived from how many tiers were unlocked:
  - **Critical Success** → every tier unlocked
  - **Success** → most tiers unlocked
  - **Partial** → first tier only
  - **Failure** → nothing unlocked

> Only materials the target creature can actually yield are listed in the menu,
> grouped by the DC required to reach them. Leave everything unticked to take
> whatever the roll unlocks, or tick specific materials to take only those.

---

## Developer Controls
### GM Settings
> **Allow Players to Open Harvest Menu**

- Enabled — Players and GMs can open the Harvest Menu.  
- Disabled — Only GMs can initiate harvests.  
- Regardless, the menu updates **in real-time** for all connected users.

### Help and the guide
- **Runes & Remnants Guide:** a journal in the module's *Runes & Remnants Guide* compendium. It covers how to harvest, craft, brew and enchant; every component, with its properties, cost and the creatures that drop it; what each component can make; and a worked gear combination for every enchantment. Open it from **Configure Settings → Runes & Remnants → Open the guide**.
- **Hover help:** hover over, or tab to, any field, icon or button in the hub for a short explanation. Turn it off with *Show hover help*.
- **Opening tab:** choose which tab the toolbar button opens the hub on.
- **Getting-started message:** the first time the world loads with the module, each user gets a short chat message, to them only, pointing to the guide.

### Accessibility
Each person sets these for their own screen, under **Configure Settings → Runes & Remnants**. They don't change anyone else's view.

- **Text size:** Normal, Larger (115%) or Largest (130%).
- **High contrast:** brighter text, solid black backgrounds, light borders and a strong focus outline. All text reaches 7:1 contrast.
- **Readable font:** a plain font (Verdana) with wider letter and line spacing, which many people with dyslexia find easier to read.
- **Reduce motion:** stops the sliding, pulsing and shimmering animations. They also stop if your computer's reduced-motion setting is on.

Whatever the settings, no text is smaller than 12px, everything meets WCAG AA contrast, and rarity is always written out as well as shown by colour.

### Roll Integration
- Uses Foundry’s built-in 5e skill system (no custom roll formulas required).
- Rolls automatically post results via `ChatMessage.create()`.
- Public API, for macros, homebrew and expansion modules:
  ```js
  const api = game.modules.get("runes-and-remnants").api;
  api.openHub({ tab: "craft" });
  api.register.recipes([...], { source: "My Homebrew" });
  ```
  Full reference: [`src/SrcDetails.md` → Extending the module](src/SrcDetails.md).

---

## Reporting Bugs and Ideas

Found something broken, or have an idea? [Open an issue](https://github.com/JahsonGA/Runes-and-Remnants/issues/new/choose)
and pick **Bug report** or **Feature request**. The module's manifest lists the
same page as its bug-report link, so Foundry and the package listing point here too.

A good bug report has:

- the module, Foundry and dnd5e versions (all shown in Foundry's setup screen);
- the steps that make it happen;
- any red lines from the browser console (F12 → Console).

Please don't paste text from commercial books into an issue. Describe the
problem in your own words; naming the item or creature is fine.

---

## Documentation Map

Detailed per-folder documentation. Each `*Details.md` covers every file in its
folder; `*Breakdown.md` files are deep dives into intricate logic.

| Area | Document | Covers |
|---|---|---|
| **Source root** | [`src/SrcDetails.md`](src/SrcDetails.md) | Module structure, logic/Foundry split, data flow |
| **Harvest system** | [`src/harvest/HarvestDetails.md`](src/harvest/HarvestDetails.md) | Full export reference for `logic.js` and `menu.js` |
| ↳ *deep dive* | [`src/harvest/LogicBreakdown.md`](src/harvest/LogicBreakdown.md) | The DC model, unlock resolution, essence gating |
| ↳ *deep dive* | [`src/harvest/MenuBreakdown.md`](src/harvest/MenuBreakdown.md) | `_startHarvest()` step by step, render behaviour |
| **Crafting** | [`src/craft/CraftDetails.md`](src/craft/CraftDetails.md) | Manufacturing, Alchemy, reagents, graded failure |
| **Enchanting** | [`src/enchant/EnchantDetails.md`](src/enchant/EnchantDetails.md) | Binding remnants, flaws, ancestral weapons |
| **Scripts** | [`scripts/ScriptsDetails.md`](scripts/ScriptsDetails.md) | Pack and journal generators, `packs:compact` |
| **Hub** | [`src/hub/HubDetails.md`](src/hub/HubDetails.md) | The tab shell and who is at the bench |
| **Shared UI** | [`src/ui/UiDetails.md`](src/ui/UiDetails.md) | The confirmation dialog, version-shimmed |
| **Game data** | [`src/data/DataDetails.md`](src/data/DataDetails.md) | `HARVEST_TABLE` contract and how to extend it |
| **Compendium** | [`packs/PacksDetails.md`](packs/PacksDetails.md) | Pack invariants and the Foundry→repo authoring workflow |
| **Templates** | [`templates/TemplatesDetails.md`](templates/TemplatesDetails.md) | Handlebars context and `data-action` conventions |
| ↳ *panels* | [`templates/panels/PanelsDetails.md`](templates/panels/PanelsDetails.md) | One per tab; layout and control conventions |
| ↳ *partials* | [`templates/partials/PartialsDetails.md`](templates/partials/PartialsDetails.md) | The shared crafter picker |
| **Styles** | [`styles/StylesDetails.md`](styles/StylesDetails.md) | Theme tokens, class conventions, animations |
| **Tests** | [`tests/TestDetails.md`](tests/TestDetails.md) | What each suite protects and what isn't covered |
| ↳ *browser* | [`tests/ui/UiDetails.md`](tests/ui/UiDetails.md) | Playwright: layout, reachability, contrast |
| **CI/CD** | [`.github/workflows/WorkflowsDetails.md`](.github/workflows/WorkflowsDetails.md) | Branch model, version format and the shared workflows it calls |
| ↳ *issues* | [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE/) | Bug report and feature request forms; blank issues are off |
| **Planning** | [`docs/DocsDetails.md`](docs/DocsDetails.md) → [`docs/ROADMAP.md`](docs/ROADMAP.md) | Phased plan, design rationale and the investment-committee decision briefs |

### Root files

| File | Purpose |
|---|---|
| `index.js` | Foundry entry point — registers settings, the `eq` helper, every panel and partial, the socket listener (harvest, craft, enchant), the Token HUD cleaver button and the scene control |
| `module.json` | Manifest — id `runes-and-remnants`, dnd5e, Foundry v11 minimum (v14 verified), declares the `harvest-items`, `alchemy-items` and `recipes` packs. **Bumping `version` here triggers a release** |
| `package.json` | Dev tooling only (`vitest`, `glob`); `npm test`, `npm run test:ui`, `npm run test:all`, `npm run check:assets`, `npm run packs:compact` |

### Where to start

- **Changing harvest difficulty?** Read [ROADMAP § 1.2](docs/ROADMAP.md) first —
  the flat-DC design is deliberate and easy to break by "fixing".
- **Adding materials?** [`src/data/DataDetails.md`](src/data/DataDetails.md) and
  [`packs/PacksDetails.md`](packs/PacksDetails.md) — item *names* are the join key.
- **Editing a compendium?** Run `npm run packs:compact` before committing — see [`packs/PacksDetails.md`](packs/PacksDetails.md).
- **Touching the harvest flow?** [`MenuBreakdown.md`](src/harvest/MenuBreakdown.md).
