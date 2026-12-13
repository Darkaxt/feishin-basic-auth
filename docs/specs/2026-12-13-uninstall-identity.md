# December 13: Windows uninstall entry distinct from upstream (ba.46)

Authority: the owner's 2026-12-13 report, "why the fuck is my feishing disconnected now?", and his follow-up that UniGetUI or Pathweft updaters were the likely cause.

## Root cause

- Running instance on 2026-12-13 17:56: upstream Feishin 1.17.0 from `%LOCALAPPDATA%\Programs\Feishin` (app-update.yml `jeffvli/feishin`), with a new blank profile `%APPDATA%\feishin`, so it had no server. The fork in `Programs\Feishin BasicAuth` (1.15.1-ba.42) and its profile were intact.
- Upstream 1.17.0 had been removed on 2026-11-25. It was installed again on 2026-11-28 15:24 (install folder and `%LOCALAPPDATA%\feishin-updater\installer.exe` created at that time), and the Start Menu `Feishin.lnk` was repointed to it. Both products use the shortcut name "Feishin".
- The fork's uninstall entry (HKCU `0dadfe7c-29c3-59dc-b6db-53d6378ed475`) said DisplayName "Feishin", Publisher "jeffvli". `winget list` correlated it with `jeffvli.Feishin` and offered "1.15.1-ba.42 → 1.17.0". A winget-based package updater acting on that offer installs upstream Feishin, which goes into its own folder beside the fork.
- Which updater ran on 2026-11-28 is not recorded locally: Pathweft's activity database does not reach back that far, and UniGetUI is not installed. The Pathweft thread was asked to check its records and to list `jeffvli.Feishin` under My forks.

## Requirements

- R1: The fork's Windows uninstall entry must not match upstream: Publisher "Darkaxt" (`author.name`). The public name stays "Feishin" (the ba.23 naming rule in `scripts/tests/product-naming.test.mjs`); app id, install folder, shortcut name and profile stay unchanged. Checked locally: DisplayName "Feishin" with Publisher "Darkaxt" is listed by winget as `ARP\User\X64\0dadfe7c-...` with no available update. A first attempt that also renamed the entry to "Feishin BasicAuth" failed the naming test and was reverted.
- R2: A regression test in the release gate pins the publisher.
- R3: Local repair: remove upstream 1.17.0 and its leftovers, point the Start Menu shortcut back at the fork, and correct the existing uninstall entry so winget stops offering the upstream update before ba.46 is installed. Pathweft lists `jeffvli.Feishin` and the fork folder under My forks (Pathweft thread, 2026-12-13); it had no WinGet install code before 1.1.168 (2026-12-07), and what ran the 2026-11-28 installer is not recorded.
- R4: Release v1.15.1-ba.46 under the normal gate, publication and independent verification.

## Stages

| Stage | Status | Acceptance |
| --- | --- | --- |
| S1 Local repair | COMPLETE | Upstream uninstalled silently (exit 0); `%APPDATA%\feishin` and `%LOCALAPPDATA%\feishin-updater` removed through transactional-cleanup (196 MB); Start Menu `Feishin.lnk` targets `Programs\Feishin BasicAuth\Feishin.exe`; the uninstall entry's Publisher was set to "Darkaxt" and `winget list --name Feishin` now shows it as `ARP\User\X64\0dadfe7c-...` with no available update. The fork started, signed in to its Navidrome server and downloaded ba.45 through the in-app updater; the owner restarted to update at 18:02 and the installed FileVersion is 1.15.1-ba.45. |
| S2 Fork change | COMPLETE | `package.json` author Darkaxt, test in `scripts/tests/fork-updater.test.mjs`, invariant in `docs/fork-maintenance.md`. |
| S3 Delivery | COMPLETE | ba.46 published and verified; see Delivery. |

## Verification

- Release gate: all 28 test groups pass (including the new publisher test) up to the expected corepack stop; node and web `tsc`, ESLint, Stylelint and the secret scan pass. All through the Coordinator pipeline gate.
- Disc image report (same day): the mini-player's record showed Navidrome's own "no cover" placeholder (blue vinyl, "navidrome" label) for Mike Oldfield, "Let There Be Light". The server returned it, so the client is not at fault. Reported to the Music Backend thread.

## Delivery

- Commit `891c1891d`, tag `v1.15.1-ba.46`, published 2026-12-13T17:22:36Z as Latest with nine assets; all published digests match the local candidate. CI "Push on development" passed.
- Independent check: the x64 installer from `releases/latest` has SHA-256 `a8be8f1503683c08e93ff81ff7b0ee2048eefdb5553537ed6797fc60b881a61c`. Its `app.asar`, `Feishin.exe`, `app-update.yml` (Darkaxt/feishin-basic-auth, cache `feishin-basic-auth-updater`) and `ffmpeg.dll` are byte-identical to `dist/win-unpacked`; FileVersion 1.15.1-ba.46, CompanyName Darkaxt, Electron 43.8.7. The NSIS script is compressed inside the installer, so the registry Publisher it writes is confirmed only after the in-app update installs it.
- Scratch (1.07 GB) and `dist`/`out` (2.66 GB) removed through transactional-cleanup.
