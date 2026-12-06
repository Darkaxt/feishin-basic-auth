# December 6 upstream maintenance (ba.44)

Authority: the weekly Reframe task `feishin-upstream-sync-release-weekly` and the standing Codex maintenance brief. No Docker, no unmerged parent PRs, no installer runs or live profile changes; the installed app updates itself through the in-app updater.

## Requirements

- R1: Integrate upstream `760b7829e3c2d9c3811ac46abc36e72f30f6d42d..1ebd61b3f72944feacb3b45892d4c66d874bc87a` (one Weblate commit, Basque `eu.json`, 24 insertions and 4 deletions). Initial divergence: fork/origin 0/0, fork/upstream 205/1.
- R2: Preserve the fork invariants in `docs/fork-maintenance.md` and every fork feature recorded in `docs/specs`.
- R3: The Basque locale stays valid JSON, has no keys missing from English, and keeps the same `{{placeholder}}` tokens.
- R4: Non-Docker source gate, node/web types, ESLint, Stylelint, secret scan, production Electron and remote builds.
- R5: Release v1.15.1-ba.44 as Latest with nine assets, verify the published installer independently, and update `docs/upstream-sync-state.json`.
- R6: Clean task scratch and `out`/`dist` through transactional-cleanup.

## Stages

| Stage | Status | Acceptance |
| --- | --- | --- |
| S1 Integration | COMPLETE | Clean merge `7fed64981` touching only `src/i18n/locales/eu.json`; no dependency change. |
| S2 Verification | COMPLETE | See below. |
| S3 Delivery | COMPLETE | Published, verified independently, scratch cleaned. |

## Verification

- Locale check: all 1,179 Basque keys exist in English with identical `{{placeholder}}` tokens.
- Release gate: all 28 test groups pass up to the expected corepack stop; node and web `tsc`, ESLint, Stylelint and the secret scan pass when run directly. All runs went through the Coordinator pipeline gate.
- Translation-only change with no dependency or layout code change, so no rendered UI check is required.

## Delivery

- Merge `7fed64981` (parents `75400b2c6`, upstream `1ebd61b3f`), release commit `bda782895`, tag `v1.15.1-ba.44`, published 2026-12-06T08:09:48Z as Latest with nine assets; all published digests match the local candidate. CI "Push on development" passed.
- Independent check: the x64 installer from `releases/latest` has SHA-256 `afd9de598f8cf3561630b1866b539bbc4ef6892878cfb43a21110e48178f6c1d`. Its `app.asar`, `Feishin.exe`, `app-update.yml` (Darkaxt/feishin-basic-auth, cache `feishin-basic-auth-updater`) and `ffmpeg.dll` are byte-identical to `dist/win-unpacked`; FileVersion 1.15.1-ba.44, Electron 43.8.7.
- Installation is left to the in-app updater.
- Final divergence: fork/upstream 207/0.
