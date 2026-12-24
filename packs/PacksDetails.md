# Packs Details

Foundry compendium packs shipped with the module.

## Files

| Pack | Entries | Type | Declared as |
|---|---|---|---|
| `harvest-items/` | 70 | `Item` (dnd5e) | `runes-and-remnants.harvest-items` |
| `alchemy-items/` | 20 | `Item` (dnd5e) | `runes-and-remnants.alchemy-items` |
| `alchemy-ingredients/` | 58 | `Item` (dnd5e) | `runes-and-remnants.alchemy-ingredients` |
| `recipes/` | 1 entry, 10 pages | `JournalEntry` | `runes-and-remnants.recipes` |
| `guide/` | 1 entry, 8 pages | `JournalEntry` | `runes-and-remnants.guide`, built by `npm run build:guide` |

Registered in [`module.json`](../module.json) under `packs`, and bundled into
every release zip.

---

## Format: LevelDB directories, not `.db` files

Foundry has stored packs as **LevelDB directories** since v11. The old
single-file NeDB `.db` format still loads — Foundry migrates it on world load
— but editing a compendium in Foundry writes LevelDB back, so that is what
the repo ships.

A pack directory holds:

| File | Keep? | What it is |
|---|---|---|
| `000005.ldb` | **yes** | the data |
| `MANIFEST-…`, `CURRENT` | **yes** | which files make up the current state |
| `000009.log` | **yes** | write-ahead log; carries data not yet compacted |
| `LOCK`, `LOG` | **no** | runtime artifacts, gitignored |

`LOCK` and `LOG` are recreated whenever Foundry opens a pack, and a stale
`LOCK` copied from another machine can stop one opening at all.

`harvest-items.db` was removed once the LevelDB directory was verified to hold
the same 70 items under the same `_id`s. It remains in git history.

Reading a pack outside Foundry needs a LevelDB client — see
[`tests/read-pack.mjs`](../tests/read-pack.mjs), which both the pack tests and
any ad-hoc inspection go through.

### Contents

Monster components across four rough categories:

- **Materials** — Hide, Pelt, Chitin, Bark, Stone, Plating, Bone, Bone Shards, Fur
- **Organs** — Heart, Liver, Brain, Breath Sac, Poison Gland, Silk Sack, Vesicle
- **Essences** — Frail, Robust, Potent, Mythic, Deific (the CR-scaled tier)
- **Fluids & sundries** — Phial of Blood/Acid/Sap/Oil/Wax/Mucus, Pouch of
  Scales/Teeth/Claws/Feathers/Dust/Spore/Pollen/Hyphae/Leaves

dnd5e item types in use: `loot`, `consumable`, `equipment`.

### Required invariants

Enforced by [`tests/harvest-pack.test.js`](../tests/TestDetails.md):

| Invariant | Why |
|---|---|
| Every entry has a unique 16-char `_id` | Without one, Foundry regenerates IDs per install, so the pack is non-deterministic and nothing can reference into it |
| Item names are unique | Names are the join key from `HARVEST_TABLE`; a duplicate resolves to whichever entry sorts first |
| No `@UUID[Item.…]` links | That form points at *world* items — a broken link in every world but the author's |
| Every `@UUID` resolves inside the pack | Links use `@UUID[Compendium.runes-and-remnants.harvest-items.Item.<id>]` |
| Every `HARVEST_TABLE` / `ESSENCE_TABLE` name exists here | Otherwise the material silently never drops |

### Disambiguated names

Four entries were renamed because they collided on the join key:

| Was | Now | Distinguished by |
|---|---|---|
| `Bone` (×2) | `Bone` / `Bone Shards` | "Bone of another…" vs "Broken shards of a skeleton" |
| `Hair` (×2) | `Hair` / `Fur` | "Hair of an unlucky solider" vs "Matted and filthy" |
| `Membrane` (×2) | `Membrane (Ooze)` / `Membrane (Plant)` | ooze surface vs plant membrane |

A `Phail of Mucus` typo orphan (placeholder description, referenced by nothing)
was removed, taking the pack from 71 to 70 entries.

Parenthetical qualifiers are the naming convention for variants — see also
`Poison Gland (Material)` / `Poison Gland (Poison)` and the `Essence (…)` tiers.

---

## Authoring workflow

The pack is edited **in Foundry**, then synced back to the repo:

1. Create or edit items in the Foundry compendium
2. Close the world, so LevelDB finishes writing and releases its lock
3. Copy the pack **directory** into `packs/` — not a `.db` file; there isn't one
4. **Run `npm test`** — `harvest-pack.test.js` catches missing `_id`s, duplicate
   names, world-item links and broken table references before they ship
5. Run **`npm run packs:compact`**, then commit. Opening a pack (Foundry, or a
   test) rotates its `.log`, `MANIFEST-*` and `CURRENT`, which shows up in
   `git status` as changes nobody made. Those files cannot be gitignored — the
   pack will not open without them — so compaction folds the data into `.ldb`
   and leaves an empty log, making the pack safe to commit once.
6. Bump `module.json` to trigger a release

Only `LOCK`, `LOG` and `LOG.old` are ignored. `tests/pack-committed.test.js`
reads the packs from `git archive HEAD`, so a pack whose data sat only in an
uncommitted file fails CI instead of shipping empty. Tests that open packs work
on a temp copy (`tests/read-pack.mjs`), so running them no longer dirties the
tree.

`npm run check:assets` separately verifies that every pack declared in
`module.json` exists on disk and is a LevelDB directory. That guard was added
after the manifest spent a while pointing at `packs/alchemy-items.db` while the
pack sat at `packs/alchemy-items` — a pack that does not load is silent at
runtime, so it has to be loud here.

> Step 4 is the important one. Foundry's own export does not guarantee the
> invariants above — the `_id`-less, world-linked state that prompted these
> tests came straight out of a normal export.

### Legacy flags

Entries still carry `flags` from the world they were authored in —
`scene-packer`, `rest-recovery`, `midiProperties`, `midi-qol`, and an
`exportSource` naming world `dividedecay`, dnd5e 3.3.1, core 11.315. These are
inert for consumers but explain the file's size.

## alchemy-ingredients

The 58 plants and reagents of `ALCHEMY_INGREDIENTS`, one `loot` item
(`system.type.value: "material"`) each. **Generated, not hand-edited**: run
`npm run build:plants` (see [Scripts](../scripts/ScriptsDetails.md)) and commit
the result.

| Part of the item | Comes from |
|---|---|
| Name, rarity, terrain, role, DC, lock, effect | `src/data/alchemy.js` |
| Description text and icon | `scripts/data/plant-entries.json` |

Each item repeats its rules under `flags["runes-and-remnants"].ingredient`
(`role`, `rarity`, `dc`, `terrain`, `locked`, `effect`, `note`), so crafting
can later read ingredients from items. **Nothing reads this pack yet**: the
bench still works from the table.

Its icons are ones already shipped in `harvest-items`, chosen by the entry's
`form` (root, leaf, seed, powder, fungus, liquid, slime, wood). Swap in
plant-specific art once each path has been checked in Foundry.

**Pack order matters.** `findCraftedItem` looks brews up by name in every Item
pack except `harvest-items`, and *Primordial Balm* is both an ingredient and a
remedy. The remedy wins only because `alchemy-items` is declared before
`alchemy-ingredients` in `module.json`. `tests/plant-pack.test.js` checks
both the shared names and that order.

## Planned

`system.rarity` is empty on most entries, and there are no module-owned flags
for category, creature source, or crafting tags. Adding them is
[ROADMAP Phase 2](../docs/ROADMAP.md) — the data layer crafting will query
instead of string-matching names.

## Related

- [Harvest table](../src/data/DataDetails.md) — what references these names
- [Pack tests](../tests/TestDetails.md)
