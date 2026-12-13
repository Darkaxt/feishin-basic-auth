# Feishin BasicAuth Fork Maintenance

This fork carries a small reverse-proxy BasicAuth patch on top of upstream
`jeffvli/feishin:development`. Keep the patch narrow and reimplement these
invariants if upstream moves code around.

## Patch invariants

- Persist only `proxyAuth.enabled`, `proxyAuth.type`, and `proxyAuth.username` in the server list.
- Store proxy BasicAuth passwords only in Electron `safeStorage` using
  `proxy-basic-auth:<serverId>`.
- Strip URL userinfo credentials from server URLs before saving; migrate those credentials into the
  proxy BasicAuth fields instead.
- Sync configured server origins to the Electron main process and inject
  `Authorization: Basic ...` only for those origins.
- Do not log, persist in Zustand, or commit proxy passwords or generated Basic headers.
- Do not overwrite an existing `Authorization` request header. This keeps Jellyfin bearer-token
  traffic intact; Navidrome and Subsonic use non-Authorization app auth paths.
- Use URL credentials only as an MPV/direct external media fallback, and only after reading the
  password from `safeStorage`.
- Point package identity, app id, and updater metadata at `Darkaxt/feishin-basic-auth`.
- Keep `author.name: Darkaxt`: it is the Publisher of the Windows uninstall entry. With "Feishin"
  by "jeffvli", winget matched the fork to `jeffvli.Feishin` and package updaters installed upstream
  Feishin beside it; "Feishin" by "Darkaxt" is not matched. The public name stays "Feishin".
- The in-app updater follows only the fork's GitHub "latest" release, with `allowPrerelease`
  off so `-ba.N` tags resolve. Keep upstream's alpha (S3 nightly) and beta channels and the
  release-channel picker out: they would replace the fork with upstream builds. When an upstream
  sync touches the updater block in `src/main/index.ts`, keep the fork module instead.
- The mini-player follows the Windows accent colour live (`system-accent-color` IPC from
  `src/main/features/core/system-accent.ts`), with readable dark/light overlay controls. Keep its
  `.mini .overlay ... [data-variant]` selectors above the shared ActionIcon variant rules.
- Playback GPU budget (`docs/specs/2026-12-13-playback-gpu.md`): the vinyl record turns in
  `steps(240, end)` (30 fps), never under an ancestor CSS filter (`.record-root` drops callers'
  filters; `.record-shadow` draws the stationary shadow). Continuous visuals (record, visualizers,
  lyrics frame loop, LidaClips ambient video) stop while their surface is off screen, using the
  `window-presentation` IPC and `src/renderer/store/window-presentation.store.ts`, because
  `backgroundThrottling: false` keeps Chromium reporting the page as visible. When an upstream
  sync touches these files, keep the gates; `scripts/tests/playback-gpu.test.mjs` checks them.

## Current patch map

- Shared helpers: `src/shared/utils/proxy-auth.ts`
- Server metadata types: `src/shared/types/domain-types.ts`, `src/shared/types/types.ts`
- Main-process header injection: `src/main/features/core/proxy-auth/index.ts`
- Renderer sync hook: `src/renderer/hooks/use-sync-proxy-auth-to-main.ts`
- Add/edit server UI and safeStorage handling:
  `src/renderer/features/servers/components/add-server-form.tsx`,
  `src/renderer/features/servers/components/edit-server-form.tsx`
- MPV fallback: `src/renderer/api/subsonic/subsonic-controller.ts`
- Fork identity/updater: `package.json`, `electron-builder*.yml`, `src/main/index.ts`,
  `src/main/fork-updater.ts`, `src/main/fork-updater-options.ts`
- Updater UI: `src/renderer/hooks/use-updater-status.ts`, `src/renderer/update-available-dialog.tsx`,
  `src/renderer/features/settings/components/update-available-button.tsx`
- Mini-player accent: `src/main/features/core/system-accent.ts`,
  `src/renderer/hooks/use-system-accent-color.ts`, `src/shared/utils/readable-foreground.ts`,
  `src/renderer/features/player/components/mini-player.module.css`

## Autonomous sync procedure

1. Fetch `upstream development` and compare it to
   `docs/upstream-sync-state.json:lastSyncedUpstreamSha`.
2. If unchanged, run the lightweight checks and exit.
3. If changed, create a sync branch from the latest upstream development branch.
4. Reapply or reimplement the BasicAuth patch using the invariants above.
5. Run the release gates. Do not publish if any gate is red.
6. If green, update `docs/upstream-sync-state.json`, set the package version to
   `<upstream-version>-ba.<run>`, merge to the fork development branch, push, and publish the
   Windows release to GitHub Releases.
7. If repair attempts are exhausted, push diagnostics/artifacts only. Keep the last good release.

## Release gates

Use `node scripts/run-basic-auth-release-gates.mjs --full` for release candidates. It runs:

- BasicAuth helper tests.
- TypeScript node and web typechecks.
- ESLint and stylelint.
- Secret-redaction scan.
- Traefik BasicAuth smoke harness.
- Windows package build.
- Release artifact validation: `latest.yml` must point at files that exist in `dist`, and release
  asset filenames must avoid whitespace so GitHub does not rewrite them during upload.

The smoke harness lives in `scripts/basic-auth-smoke.mjs` and starts Navidrome behind Traefik
BasicAuth. It verifies the protected proxy path before client packaging. If the client code or
Electron networking changes materially, extend this harness rather than weakening the gate.
