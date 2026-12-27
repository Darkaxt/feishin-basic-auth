# December 27 upstream maintenance (ba.48)

Authority: the weekly Reframe task `feishin-upstream-sync-release-weekly` and the standing maintenance brief. No Docker, no unmerged parent PRs, no installer runs or live profile changes; the installed app updates itself through the in-app updater. Status and evidence are in the GitHub issue "Upstream sync 2026-12-27 (ba.48)".

## Requirements

- R1: Integrate upstream `6945af695f2eaa81b4d483ff3810f94f3ad21503..1e0c54381f7f8663e88b82bcdfad2bd7645bcf7f` (five commits: #2642 mpv recovery after suspend, #2794 Subsonic tracks without contentType, #2802 gnome-libsecret value, #2811 ms unit on the duration filter, one Weblate update).
- R2: Preserve the fork invariants in `docs/fork-maintenance.md` and every fork feature recorded in `docs/specs`.
- R3: Combine #2642 with the fork's `player-set-queue` (result, restored position, paused resume):
  - a failed load of the current song stops the renderer and does not advance the queue; the next play reloads the track, from its saved position, also in shuffled order;
  - the failure is the result of the set-queue call, and only the request that is still current stops the player: moving to another track, starting radio or an mpv restart supersedes it;
  - a superseded request performs no further mpv step, is not sent at all when it is overtaken while queued or while its stream URL resolves, and is not reported as loaded or failed;
  - any queue step (load, append, seek) cut off by mpv exiting or being restarted returns, so the serialized queue sync cannot block recovery; syncs queued for the old instance are dropped;
  - a pause that arrives while a song loads is honored when the load finishes;
  - a station that fails to load clears radio and stops the shared player without resetting the song; an active station is reloaded into a recreated mpv;
  - a double resume signal reloads mpv once.
- R4: Non-Docker source gate, node/web types, ESLint, Stylelint, secret scan, production Electron and remote builds.
- R5: Release v1.15.1-ba.48 as Latest with nine assets, verify the published installer independently, and update `docs/upstream-sync-state.json`.
- R6: Clean task scratch and `out`/`dist` through transactional-cleanup.

## Plan

| Stage | Covers | Verification |
| --- | --- | --- |
| Single stage | R1 to R6 | Handler regressions in `scripts/tests/mpv-process-errors.test.mjs`, engine, radio and `mediaPlay` regressions in `scripts/tests/upstream-sync.test.mjs`, coordinator regression in `scripts/tests/mpv-queue-sync.test.mjs`, gates, source audit, build, published-installer check |

Review Focus: mpv dies or the PC resumes while a song is loading; the server is unreachable at startup with a paused song; rapid next/previous; radio playing when a load fails; Play pressed after the queue ended.

No dependency or layout change (one text label in a settings field), so no rendered UI check is required.
