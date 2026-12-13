# Playback GPU and CPU load (2026-12-13)

Status: ACTIVE

## Problem

The owner measured Feishin at 21% GPU while music played, more than the Windows desktop
compositor, and the mouse cursor stutters during playback. Audio plays in mpv; the renderer
only draws the UI. He mostly uses the vinyl mini player on a 3440-wide 164 Hz display
(RTX 4090 Laptop).

Measured with a hidden Electron 43 harness that copies the mini-player turntable at
320x320 on that display (GPU engine % of the harness processes, 20 s samples):

| Variant | GPU % |
| --- | --- |
| As shipped (linear rotation, drop-shadow filter on the record's ancestor) | 12.9 |
| No ancestor filter | 9.5 |
| Stepped rotation, 30 fps | 2.7 |
| Stepped rotation 30 fps, no ancestor filter | 1.9 |
| Stepped rotation 60 fps, no ancestor filter | 3.2 |
| Record not turning | 0 |

Four read-only QA reviews (two GPT, two Gemini) also found that the fork's mini player keeps
the whole desktop layout mounted under `content-visibility: hidden`, which stops layout and
paint but not `requestAnimationFrame`, WebGL, canvas or `<video>`. With upstream's
`backgroundThrottling: false`, the same work also continues while the window is minimized
or in the tray, and Chromium keeps reporting the page as visible.

## Requirements

- GPU-1: The vinyl record (mini player and full-screen player) turns in steps of 30 per
  second, not at the display refresh rate. Rotation period stays 8 s.
- GPU-2: No CSS filter sits on an ancestor of the turning record. The look is kept with a
  stationary circular shadow, and explicit-track blur moves onto the artwork inside the
  record. Static covers and placeholders keep their existing shadow and blur.
- GPU-3: The main process tells the renderer when the window is minimized, restored, hidden
  or shown. The record stops turning while its surface is off screen (mini player: window
  hidden; desktop: window hidden or mini player active).
- GPU-4: Visualizers (Butterchurn, AudioMotion) stop drawing, and system-audio capture is
  released, while the desktop layout is off screen or the sidebar that hosts the sidebar
  visualizer is closed. They resume when it returns.
- GPU-5: Synchronized and karaoke lyrics stop their frame loop while the desktop layout is
  off screen and resume on return. Ordinary 500 ms MPV position steps are not treated as
  seeks (they rebuilt the whole lyrics view).
- GPU-6: The LidaClips ambient background video pauses while the desktop layout is off
  screen and realigns with the song when it returns. Foreground clip mode is not changed.
- GPU-7: The MPV engine's second, 250 ms position poll that fed a no-op callback is removed;
  the 500 ms poll that updates the timestamp store stays.
- GPU-8: The scrolling title's 5 s pause uses a timer instead of a frame loop. The
  waveform bar stops creating a throwaway `<audio>` element on every render.
- GPU-9: Playback itself (track end, auto-next, queue, scrobble, sleep timer, remote,
  tray and media keys) is not gated; `backgroundThrottling` stays off.

Assessed and left unchanged: the 1 Hz `renderer-player-current-time` send (one message a
second), the timestamp store's IndexedDB persistence (one small write per 500 ms tick, used
for resume), forced GC every 5 minutes (needs a trace), mini-player drag IPC (only while
dragging), and the static SVG grain (no per-frame cost measured).

## Plan

| Stage | Covers | Verification |
| --- | --- | --- |
| 1 Source | GPU-1 to GPU-9 | Source review; `scripts/tests/playback-gpu.test.mjs`, presentation case in `mini-player-renderer.test.mjs` |
| 2 Validation and release | all | Release gates, tsc, eslint, stylelint, secrets, build; harness re-measure of the shipped CSS; ba.47 release verified |

## Ledger

| Stage | Status | Evidence |
| --- | --- | --- |
| 1 Source | COMPLETE | Window presentation IPC in `src/main/index.ts`, `src/preload/browser.ts`, `src/renderer/store/window-presentation.store.ts`, subscribed in `use-mini-player.ts`; vinyl in `vinyl-artwork.{tsx,module.css}`, `mini-player.{tsx,module.css}`, `full-screen-player-image.tsx`; visualizers in `use-is-local-visualizer-surface-visible.ts`, Butterchurn and AudioMotion; lyrics in both synchronized lyrics views; LidaClips ambient; MPV engine; text scrolling; waveform |
| 2 Validation and release | ACTIVE | |

Blockers: 0. Tracked deferrals: 0.
