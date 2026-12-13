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
| S1 Integration | ACTIVE | Clean merge touching only `src/main/features/linux/mpris.ts`; no dependency change. |
| S2 Verification | PENDING | Gate, types, lint, secrets, builds. |
| S3 Delivery | PENDING | Published, verified independently, scratch cleaned. |
