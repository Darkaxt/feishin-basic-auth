/* eslint-disable @typescript-eslint/explicit-function-return-type -- Source regression fixture. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const rule = (css, selector) => {
    const start = css.indexOf(`${selector} {`);
    assert.notEqual(start, -1, `${selector} rule exists`);
    return css.slice(start, css.indexOf('}', start));
};

// Measured on a 164 Hz display: the record turning at display refresh under a drop-shadow
// filter used ~12.9% GPU in the mini player; stepped 30 fps rotation without it ~2%.
test('the vinyl record turns in 30 fps steps, not at display refresh', () => {
    const css = read('src/renderer/features/player/components/vinyl-artwork.module.css');
    assert.match(rule(css, '.rotating'), /animation-timing-function:\s*steps\(240,\s*end\)/);
});

test('no filter sits on an ancestor of the turning record', () => {
    const vinylCss = read('src/renderer/features/player/components/vinyl-artwork.module.css');
    assert.match(rule(vinylCss, '.record-root'), /filter:\s*none\s*!important/);
    assert.match(rule(vinylCss, '.record-shadow'), /box-shadow:/);
    const miniCss = read('src/renderer/features/player/components/mini-player.module.css');
    assert.doesNotMatch(rule(miniCss, '.artwork'), /filter:/);
    const mini = read('src/renderer/features/player/components/mini-player.tsx');
    assert.doesNotMatch(mini, /filter:/, 'no inline filter on the turntable wrapper');
    assert.match(mini, /surface="mini"/);
});

test('rotation pauses while its surface is not on screen', () => {
    const vinyl = read('src/renderer/features/player/components/vinyl-artwork.tsx');
    assert.match(vinyl, /presentation\.rotate && presented \? 'running' : 'paused'/);
    const main = read('src/main/index.ts');
    for (const event of ['minimize', 'restore', 'hide', 'show']) {
        assert.ok(main.includes(`mainWindow.on('${event}', publishPresentation)`), event);
    }
});

test('visualizers and capture stop when the desktop layout is hidden or the sidebar is closed', () => {
    const hook = read(
        'src/renderer/features/player/hooks/use-is-local-visualizer-surface-visible.ts',
    );
    assert.match(hook, /desktopPresented &&/);
    assert.match(hook, /rightExpanded &&/);
    const butterchurn = read(
        'src/renderer/features/visualizer/components/butternchurn/visualizer.tsx',
    );
    assert.match(butterchurn, /!isVisualizerReady \|\| !desktopPresented\) return;/);
    const analyzer = read(
        'src/renderer/features/visualizer/components/audiomotionanalyzer/visualizer.tsx',
    );
    assert.match(analyzer, /isPlaying &&\s*desktopPresented/);
});

test('lyrics stop their frame loop when hidden and do not treat a 500 ms MPV step as a seek', () => {
    for (const path of [
        'src/renderer/features/lyrics/synchronized-lyrics.tsx',
        'src/renderer/features/lyrics/synchronized-karaoke-lyrics.tsx',
    ]) {
        const source = read(path);
        const threshold = Number(/SEEK_DETECT_THRESHOLD_MS = (\d+)/.exec(source)?.[1]);
        assert.ok(threshold >= 1000, `${path} seek threshold ${threshold}`);
        assert.match(source, /!isDesktopPresented\(\)/);
    }
});

test('the MPV engine no longer runs a second position poll for a no-op callback', () => {
    const engine = read('src/renderer/features/player/audio-player/engine/mpv-player-engine.tsx');
    assert.doesNotMatch(engine, /PROGRESS_UPDATE_INTERVAL|onProgress/);
    const player = read('src/renderer/features/player/audio-player/mpv-player.tsx');
    assert.match(player, /setInterval\(/, 'the useful timestamp poll stays');
});

test('the scrolling title pause is a timer, not a frame loop', () => {
    const source = read('src/shared/components/text-scrolling/text-scrolling.tsx');
    assert.doesNotMatch(source, /requestAnimationFrame\(/);
    assert.match(source, /setTimeout\(resolve, ms\)/);
});
