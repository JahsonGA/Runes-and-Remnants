# Workflows Details

GitHub Actions for CI and release automation. Every file here is a short
**caller**: the steps themselves live in the shared repo
[JahsonGA/development-tool-templates](https://github.com/JahsonGA/development-tool-templates),
pinned to its `v1` tag, so a fix there reaches this repo without copying files.

## Files

| File | Trigger | Shared workflow | Does |
|---|---|---|---|
| [`ci.yml`](ci.yml) | push, PR | `foundry-ci.yml` | Vitest, ESLint and `npm run check:assets`, as three jobs |
| [`guard-main-pr.yml`](guard-main-pr.yml) | PR → `main` | `guard-main-pr.yml` | Fails unless the PR comes from `beta` and its version hasn't shipped |
| [`release-beta.yml`](release-beta.yml) | push to `beta` touching `module.json` | `foundry-release.yml` (`channel: beta`) | Pre-release `vX.Y.ZvW-beta` |
| [`release-stable.yml`](release-stable.yml) | push to `main` touching `module.json` | `foundry-release.yml` (`channel: stable`) | Release `vX.Y.Z` |

---

## Branch model

```
feature ──► beta ──► main
             │         │
             │         └─► release-stable.yml → vX.Y.Z        (vW dropped)
             └─► release-beta.yml             → vX.Y.ZvW-beta (pre-release)
```

`guard-main-pr.yml` makes sure `main` only receives PRs from `beta`, so every
stable release has been through a beta first.

## Version format

| Where | Format | Example |
|---|---|---|
| `beta` | `X.Y.ZvW`, W = beta build | `2.0.2v3` → pre-release `v2.0.2v3-beta` |
| production release | `X.Y.Z` only | `2.0.2` → release `v2.0.2` |

You only ever edit `version` on `beta`. Bumping it is the one action that
publishes a beta; merging `beta` into `main` publishes the stable `X.Y.Z`.
The PR check fails first if that `X.Y.Z` has already shipped, so start each
release cycle on beta at the next `X.Y.Zv1`.

## How a release is built

Neither release workflow commits anything back to the repo. Both:

1. Read `version` from `module.json`. Beta uses it as-is; stable drops the
   `vW`. A version that isn't `X.Y.Z`/`X.Y.ZvW` fails the run.
2. Stop if the tag already exists: quietly for beta (a `module.json` edit
   without a bump), as an error for stable.
3. Stamp the `module.json` that goes into the release with that version,
   `download` = this release's `module.zip`, and
   `manifest` = `releases/latest/download/module.json`.
4. Zip `module.json index.js LICENSE src styles templates packs`, minus
   `*Details.md`, `*Breakdown.md`, art sources and LevelDB lock/log files.
5. Publish the release with `module.json` and `module.zip` attached. Beta is
   marked pre-release, which keeps it out of `releases/latest`.

Because Foundry reads the manifest from `releases/latest`, every install
and update sees only stable `X.Y.Z` releases. The `module.json` in the repo
keeps the beta version and the `releases/latest` links; it isn't what
Foundry installs from.

**Older installs.** Releases up to `v2.0.1v3` used the manifest
`raw.githubusercontent.com/.../main/module.json`. Foundry follows the
`manifest` field of each update, so those installs move to the
`releases/latest` link with their next update and stay there.

---

## Maintenance notes

**One zip list.** Beta and stable pass the same `zip-paths` and share the
exclusion list in the shared workflow, so the two packages can't drift.
Keep `zip-paths` identical in both callers.

**Changing the steps.** Edit the shared repo, not these callers. A change
that keeps every input working moves its `v1` tag; a breaking one ships as
`v2`, and this repo moves by editing `@v1` here.

**Lint is advisory.** The lint job prints "No ESLint found, skipping" when
`node_modules/.bin/eslint` is absent. ESLint is not in `devDependencies`, so
it passes without linting anything until ESLint is added.

## Related

- [Tests](../../tests/TestDetails.md) — what the CI jobs run
- [Packs](../../packs/PacksDetails.md) — content bundled into each release
