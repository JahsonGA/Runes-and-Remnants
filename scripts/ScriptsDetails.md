# Scripts Details

Developer tooling. None of it ships to users or runs inside Foundry, except
`export-alchemy-items.js`, which is pasted into a Foundry macro.

| File | Run with | Purpose |
|---|---|---|
| [`build-guide-journal.mjs`](build-guide-journal.mjs) | `npm run build:guide` | Builds the `guide` pack: the "Runes & Remnants Guide" journal. Its pages come from [`guide-pages.mjs`](guide-pages.mjs): how-to pages written by hand, and component, what-it-makes and gear-combination pages generated from the data tables. Guarded by `tests/guide.test.js`, which fails if the shipped pack is stale |
| [`build-recipe-journal.mjs`](build-recipe-journal.mjs) | `npm run build:journal` | Generates the `recipes` journal pack from the same tables the crafting code reads, so the book cannot drift from the rules. `--append` adds only missing pages to a live entry and links them into `entry.pages`. Guarded by `tests/recipe-journal.test.js` |
| [`build-alchemy-items.mjs`](build-alchemy-items.mjs) | `npm run build:alchemy` | Writes the twenty home-remedy items (one JSON each, plus the `alchemy-items` pack). Schema comes from a real item authored in Foundry, so it matches dnd5e 3.3.1 by construction. Safe to rerun: each remedy keeps its shipped id (`REMEDY_ITEM_ID` in `src/data/alchemy-effects.js`) and its icon and order from the existing pack |
| [`build-plant-items.mjs`](build-plant-items.mjs) | `npm run build:plants` | Writes the 58 ingredient items into the `alchemy-ingredients` pack. Rules come from `ALCHEMY_INGREDIENTS`, description text and icon from [`data/plant-entries.json`](data/plant-entries.json). Ids are stable, so a rebuild of unchanged data writes the same items. Compacts its own pack. Guarded by `tests/plant-pack.test.js` |
| [`pack-ids.mjs`](pack-ids.mjs) | imported | `idFor` (stable 16-character ids) and `esc`, shared by both item builders |
| [`export-alchemy-items.js`](export-alchemy-items.js) | Foundry macro (Script) | Exports hand-built brews from the Items sidebar as one JSON file, stripped of world-specific data, to feed the build above |
| [`compact-packs.mjs`](compact-packs.mjs) | `npm run packs:compact` | Compacts every LevelDB pack so the write-ahead log is empty and the pack commits cleanly. Run after real pack edits, before committing |

## Conventions

- Source files use CRLF line endings. A Node `String.replace` written with `\n`
  fails silently on them; match `\r?\n`.
- Journal pages are stored under their own LevelDB keys
  (`!journal.pages!<entry>.<page>`) and the entry's `pages` array lists their
  ids. Deleting an entry without its pages leaves orphans, which trip the
  duplicate-id test.
- Journal entries created in Foundry default to `ownership.default: 0`, which
  hides them from players. The project test requires at least 2.

## Related

- [Packs](../packs/PacksDetails.md) — the invariants these scripts must preserve
- [Data](../src/data/DataDetails.md) — the tables the generators read
