# Workflows Details

GitHub Actions for CI and release automation.

## Files

| File | Trigger | Purpose |
|---|---|---|
| [`tests.yml`](tests.yml) | push, PR | `npm test` (Vitest) |
| [`assets-check.yml`](assets-check.yml) | push, PR | `npm run check:assets` |
| [`lint.yml`](lint.yml) | push, PR | ESLint, skipped if not installed |
| [`block-non-beta-merge.yml`](block-non-beta-merge.yml) | PR → `main` | Rejects PRs whose head branch isn't `beta`, and PRs that would release an X.Y.Z that already exists |
| [`release-beta.yml`](release-beta.yml) | push to `beta` touching `module.json` | Beta tag + prerelease zip |
| [`release-merge.yml`](release-merge.yml) | push to `main` touching `module.json` | Stable tag + release zip |

All use `ubuntu-latest`, Node 20, and `npm ci || npm i`.

---

## Branch model

```
feature ──► beta ──► main
             │         │
             │         └─► release-merge.yml  → vX.Y.Z      (vW dropped)
             └─► release-beta.yml             → vX.Y.ZvW-beta
```

`block-non-beta-merge.yml` enforces that `main` only ever receives PRs from
`beta`, so every stable release has been through a beta first.

## Version format

| Where | Format | Example |
|---|---|---|
| `beta` | `X.Y.ZvW`, W = beta build | `2.0.2v3` → tag `v2.0.2v3-beta` |
| `main` (production) | `X.Y.Z` only | `2.0.2` → tag `v2.0.2` |

You only ever edit the version on `beta`. When `beta` merges into `main`,
`release-merge.yml` drops the `vW`, writes the plain `X.Y.Z` into `main`'s
`module.json` with the stable download URL, and releases `vX.Y.Z`. The PR
check fails first if that `X.Y.Z` has already shipped, so start each new
release cycle on beta at the next `X.Y.Zv1`.

When you merge `main` back into `beta` to clear a conflict, keep **beta's**
`version` and `download` lines: `main` holds the stable values, and taking
them would start a beta release labelled with the stable number.

## Release automation

Both release workflows are **version-triggered**: they fire only when a push
modifies `module.json`, and skip if the tag already exists. Bumping `version`
in `module.json` is the single action that publishes a release.

Both guard with `if: github.actor != 'github-actions[bot]'` so the bot's own
commits don't retrigger them.

### `release-beta.yml`

1. Read `.version` from `module.json` via `jq`
2. **Rewrite `.download`** to the beta asset URL and commit it back — this is
   what makes the manifest self-updating for beta testers
3. Skip if `v{version}-beta` already exists, else create and push the tag
4. Zip the module, excluding `.git`, `.github`, `node_modules`, `tests`,
   `scripts`, art sources (`*.psd`, `*.ai`, `*.blend`), `.DS_Store`, `README*.md`
5. Publish a prerelease with the zip and `module.json` attached

### `release-merge.yml`

1. Read `.version`, drop any `vW` suffix; fail if it isn't `X.Y.Z`/`X.Y.ZvW`
   or if `vX.Y.Z` already exists
2. Rewrite `.version` to `X.Y.Z` and `.download` to the stable asset URL,
   commit back to `main`
3. Tag `vX.Y.Z`, zip with the same allowlist as beta, publish the release

Every step after the check runs only when it passes, so a failed check never
publishes anything.

### What ships

The zip excludes tests and READMEs but **not** `docs/` or `packs/`. The
compendium shipping is intentional — it is the module's content. The `docs/`
folder ships as a side effect of the exclusion list; add it to both `-x` lists
if that isn't wanted.

---

## Maintenance notes

**Two `zip -x` lists must stay in sync.** They are duplicated across the two
release workflows; a new exclusion added to one and not the other produces
divergent beta and stable packages.

**The README build badge points at a workflow that doesn't exist.** It
references `release-on-version-bump.yml`; the actual files are
`release-beta.yml` and `release-merge.yml`, so the badge renders as unknown.
Worth repointing.

**Lint is advisory.** `lint.yml` checks for `node_modules/.bin/eslint` and
prints "No ESLint found, skipping" when absent. ESLint is not currently in
`devDependencies`, so this job always passes without linting anything. It
becomes a real gate the moment ESLint is added.

## Related

- [Tests](../../tests/TestDetails.md) — what `tests.yml` and `assets-check.yml` run
- [Packs](../../packs/PacksDetails.md) — content bundled into each release
