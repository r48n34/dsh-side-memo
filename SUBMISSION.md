# Release status — `r48n34/dsh-side-memo` v1.4.0

Internal checklist for the **v1.4.0** release, prepared on **2026-12-17**. This file records what was verified in the local checkout and what still has to happen on npm and GitHub; nothing below claims that v1.4.0 has already been published.

## Verified in the local release tree

- [x] Version `1.4.0` is set in `package.json`, all three README badges match, and the top `CHANGELOG.md` section is `1.4.0 — 2026-12-17`. The preferences work originally listed under "Unreleased" is part of this release entry.
- [x] `engines.node` is `>=22` and `engines.dsh` is `^0.3.0-rc.2`. The READMEs target DSH 0.3.x and were checked against the running **0.3.0-rc.2** runtime; the plugin's Side Memo settings section is active there. The older 0.2.x line is no longer a target of this release.
- [x] TypeScript type-check (`tsc -p tsconfig.json`) and the compiled artifact build (`node scripts/build.mjs`) pass; `client.js` is regenerated from `src/` and stays under the 512 KiB ceiling.
- [x] The full unit suite passes against the freshly built `client.js`, including the new preference-store, behavior, Settings wiring, notes-preference wiring, and hardening regression suites. The suite uses Node's built-in test runner only.
- [x] New hardening coverage uses an effect-running React stand-in: turning drag-to-chat off rejects a memo drag already in progress, including its plain-text fallback, and repeated successful saves restart the feedback timer.
- [x] No runtime dependencies are published. The checkout's only dev dependencies remain `typescript` and `@types/react`.
- [x] CI on `main`/pull requests checks type-checking, a fresh build against the committed artifacts, the unit tests, and the actual npm tarball contents.
- [x] `npm pack --dry-run` reports `dsh-side-memo@1.4.0` with **11 files**: `LICENSE`, `README.md`, `assets/plugin0_0_1_screenshot.jpg`, `assets/side-memo-banner.png`, `client.js`, `cordis.patch.yml`, `icon.svg`, `index.js`, `locale/en.json`, `locale/zh.json`, and `package.json`.
- [x] The two README gaps recorded for earlier releases are addressed for the next publish: the screenshot is in `files` and therefore in the tarball, and the localized READMEs now live under `docs/` rather than the package root so npm's README picker selects the English `README.md`.
- [x] Local release scaffolding (`.dsh-test/`, `.dsh-install/`, `.npm-cache/`, `test/e2e/.runtime/`) and the local `backup/pre-release-history` branch are ignored or local-only. Do not add them to the release commit or push the backup branch.

## Still requires publication access

These steps need GitHub/npm credentials and were not performed while preparing the release tree:

- [ ] Commit the release tree, push `main`, and wait for the CI run on that commit to finish green.
- [ ] Confirm the publish path. Tag-triggered publishing uses the optional repository secret `NPM_TOKEN` in `.github/workflows/release.yml`; without it the workflow still creates the GitHub Release but skips `npm publish`. A local `npm publish` needs working npm authentication and `yarn` available for `prepublishOnly` (`corepack yarn` is available here; the plain `yarn` shim was not enabled in the preparation shell).
- [ ] Create and push the release tag at the final release commit, for example `git tag -a v1.4.0 -m "dsh-side-memo v1.4.0"` and `git push origin v1.4.0`. Pushing `main` alone does not trigger `.github/workflows/release.yml`.
- [ ] Verify npm: `latest` should become `1.4.0`; the registry tarball should list the 11 files above; the package readme should be the English `README.md`; both shipped README images should resolve; `gitHead` should match the tagged commit.
- [ ] Verify GitHub: the `v1.4.0` tag and GitHub Release should exist and the release notes should describe this release. This file can then be updated with the confirmed publication facts or removed if it is no longer useful.

## Registry baseline observed before this release

On 2026-12-17 the public npm registry reported `latest` = `1.3.1` (published versions `0.0.0-stage`, `1.1.0`, `1.2.0`, `1.3.0`, `1.3.1`); `1.4.0` was not yet published. The previously published package stored `README.zh-TW.md` as its package readme and did not contain the README screenshot. GitHub showed only the `v1.1.0` tag and Release even though later versions exist on npm. Publishing v1.4.0 through its tag brings the GitHub Release up to date with this release; earlier missing tags/Releases are optional backfill.

## Listing metadata

- Category: `ui` — adds a panel to the existing right sidebar, ships no agent-facing tools, and is not a theme.
- Install command shown to users: `dsh plugin --profile web add dsh-side-memo`; GitHub-source fallback: `dsh plugin --profile web add github:r48n34/dsh-side-memo`.
- Icon: `assets/icon-180.png`; screenshot: `assets/plugin0_0_1_screenshot.jpg`.
- npm package: `dsh-side-memo`; GitHub repository: `r48n34/dsh-side-memo`; license: MIT.
