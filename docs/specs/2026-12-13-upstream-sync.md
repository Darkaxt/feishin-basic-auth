# December 13 upstream maintenance (ba.45)

Authority: the weekly Reframe task `feishin-upstream-sync-release-weekly` and the standing Codex maintenance brief. No Docker, no unmerged parent PRs, no installer runs or live profile changes; the installed app updates itself through the in-app updater.

## Requirements

- R1: Integrate upstream `1ebd61b3f72944feacb3b45892d4c66d874bc87a..6945af695f2eaa81b4d483ff3810f94f3ad21503` (one commit, #2737 "fix(player): sanitize MPRIS track IDs", `src/main/features/linux/mpris.ts`). Initial divergence: fork/origin 0/0, fork/upstream 208/1.
- R2: Preserve the fork invariants in `docs/fork-maintenance.md` and every fork feature recorded in `docs/specs`.
- R3: The MPRIS track ID change is Linux-only; confirm it type-checks and does not touch Windows code paths.
- R4: Non-Docker source gate, node/web types, ESLint, Stylelint, secret scan, production Electron and remote builds.
- R5: Release v1.15.1-ba.45 as Latest with nine assets, verify the published installer independently, and update `docs/upstream-sync-state.json`.
- R6: Clean task scratch and `out`/`dist` through transactional-cleanup.

## Stages

| Stage | Status | Acceptance |
| --- | --- | --- |
| S1 Integration | COMPLETE | Clean merge `b490fa5ba` touching only `src/main/features/linux/mpris.ts`; no dependency change. |
| S2 Verification | COMPLETE | See below. |
| S3 Delivery | COMPLETE | Published, verified independently, scratch cleaned. |

## Verification

- The upstream change replaces every character outside `[A-Za-z0-9_]` in the MPRIS track object path (previously only the first `-` was removed). `src/main/features/linux/mpris.ts` loads only on Linux; no Windows path or fork invariant is touched.
- Release gate: all 28 test groups pass up to the expected corepack stop; node and web `tsc`, ESLint, Stylelint and the secret scan pass when run directly. All runs went through the Coordinator pipeline gate.
- Main-process Linux-only change with no dependency or layout change, so no rendered UI check is required.

## Delivery

- Merge `b490fa5ba` (parents `c8fd4fd43`, upstream `6945af695`), release commit `a39d1689d`, tag `v1.15.1-ba.45`, published 2026-12-13T11:35:36Z as Latest with nine assets; all published digests match the local candidate. CI "Push on development" passed.
- Independent check: the x64 installer from `releases/latest` has SHA-256 `40d662181788610893a43d637e260a7733a6d93415173425637dbed92f071e3b`. Its `app.asar`, `Feishin.exe`, `app-update.yml` (Darkaxt/feishin-basic-auth, cache `feishin-basic-auth-updater`) and `ffmpeg.dll` are byte-identical to `dist/win-unpacked`; FileVersion 1.15.1-ba.45, Electron 43.8.7.
- Installation is left to the in-app updater.
- Scratch (1.07 GB) and `dist`/`out` (2.66 GB) removed through transactional-cleanup.
- Final divergence: fork/upstream 211/0.
