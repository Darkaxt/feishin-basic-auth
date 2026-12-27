/* eslint-disable @typescript-eslint/explicit-function-return-type -- Node runs these JavaScript tests directly. */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

test('nonfatal unhandled rejections do not tear down mpv', () => {
    const source = readFileSync(resolve('src/main/features/core/player/index.ts'), 'utf8');
    const handler = source.match(/process\.on\('unhandledRejection',[\s\S]*?\n\}\);/);

    assert.ok(handler, 'missing unhandledRejection handler');
    assert.match(handler[0], /log\.error\('Unhandled rejection:'/);
    assert.doesNotMatch(handler[0], /cleanupMpv/);
});

test('nonfatal uncaught exceptions do not tear down mpv', () => {
    const mainSource = readFileSync(resolve('src/main/index.ts'), 'utf8');
    const playerSource = readFileSync(resolve('src/main/features/core/player/index.ts'), 'utf8');
    const mainHandler = mainSource.match(/process\.on\('uncaughtException',[\s\S]*?\n\}\);/);

    assert.ok(mainHandler, 'missing main uncaughtException handler');
    assert.match(mainHandler[0], /log\.error\('Error in main process'/);
    assert.doesNotMatch(playerSource, /process\.on\('uncaughtException'/);
});

test('unexpected mpv exits request recovery while intentional exits do not', () => {
    const source = readFileSync(resolve('src/main/features/core/player/index.ts'), 'utf8');

    assert.match(source, /const expectedMpvProcesses = new WeakSet<ChildProcess>\(\)/);
    assert.match(source, /mpvProcess\?\.once\('exit', \(code, signal\) =>/);
    assert.match(source, /expectedMpvProcesses\.has\(mpvProcess\)/);
    assert.match(source, /expectedMpvProcesses\.add\(mpvProcess\)/);
    assert.match(source, /MPV process exited unexpectedly/);
    assert.match(source, /webContents\.send\('renderer-mpv-reconnect'/);
});

test('unexpected mpv recovery resumes from the latest matching song position', () => {
    const source = readFileSync(
        resolve('src/renderer/features/player/audio-player/engine/mpv-player-engine.tsx'),
        'utf8',
    );

    assert.match(source, /const recoveryPositionRef = useRef/);
    assert.match(source, /recoveryPositionRef\.current = \{[\s\S]*songId:[\s\S]*timestamp:/);
    assert.match(
        source,
        /startTime: getRestoredPlaybackStartTime\(\{[\s\S]*savedSongId:[\s\S]*savedTimestamp:/,
    );
    assert.match(source, /recoveryPositionRef\.current = null/);
});

test('unexpected mpv recovery snapshots play state before reinitialization', () => {
    const source = readFileSync(
        resolve('src/renderer/features/player/audio-player/engine/mpv-player-engine.tsx'),
        'utf8',
    );

    assert.match(
        source,
        /recoveryPositionRef\.current = \{[\s\S]*isPlaying:\s*playerData\.status === PlayerStatus\.PLAYING/,
    );
    assert.match(
        source,
        /replaceMpvQueue\(transcode, isLatest, \{[\s\S]*isPlaying:\s*recoveryPosition\?\.isPlaying/,
    );
    assert.match(source, /isPlaying:\s*options\?\.isPlaying \?\? status === PlayerStatus\.PLAYING/);
});

test('production logging cannot recurse on a broken inherited console pipe', () => {
    const loggerSource = readFileSync(resolve('src/main/logger.ts'), 'utf8');
    const mainSource = readFileSync(resolve('src/main/index.ts'), 'utf8');
    const playerSource = readFileSync(resolve('src/main/features/core/player/index.ts'), 'utf8');
    const mainHandler = mainSource.match(/process\.on\('uncaughtException',[\s\S]*?\n\}\);/);

    assert.match(loggerSource, /const consoleLoggingEnabled =/);
    assert.match(loggerSource, /log\.transports\.console\.level = consoleLoggingEnabled/);
    assert.match(loggerSource, /process\.stdout\.on\('error', handleConsoleStreamError\)/);
    assert.match(loggerSource, /process\.stderr\.on\('error', handleConsoleStreamError\)/);
    assert.ok(mainHandler, 'missing main uncaughtException handler');
    assert.match(mainHandler[0], /if \(isBrokenPipeError\(error\)\)\s*\{\s*return;/);
    assert.doesNotMatch(playerSource, /process\.on\('uncaughtException'/);
});

test('mpv shutdown targets node-mpv child process and waits for its exit', () => {
    const source = readFileSync(resolve('src/main/features/core/player/index.ts'), 'utf8');
    const cleanup = source.match(/const cleanupMpv = async[\s\S]*?\n\};/);

    assert.ok(cleanup, 'missing cleanupMpv helper');
    assert.match(source, /\.mpvPlayer/);
    assert.match(source, /waitForMpvProcessExit/);
    assert.doesNotMatch(source, /const QUIT_TIMEOUT_MS/);
    assert.doesNotMatch(source, /\.mpvProcess|\(instance as any\)\.process/);
    assert.doesNotMatch(cleanup[0], /instance\.stop/);
});

// Runs the real player-set-queue handler against a scripted mpv.
function loadSetQueue(load, seek = async () => {}) {
    const source = readFileSync(resolve('src/main/features/core/player/index.ts'), 'utf8');
    const slice = (from, to) => {
        const start = source.indexOf(from);
        const end = source.indexOf(to, start);
        assert.ok(start >= 0 && end > start, `${from} is present`);
        return source.slice(start, end);
    };
    const { outputText } = ts.transpileModule(
        `let suppressRendererPlaybackEvents = false;
        let playbackEventGeneration = 0;
        let loadFailed = false;
        let pauseAfterLoad;
        let setQueueGeneration = 0;
        ${slice('const sendRendererPlaybackEvent', 'type NodeMpvError')}
        ${slice('const untilMpvExit', 'const quit = async')}
        ${slice("ipcMain.on('player-play'", '// Stops the player')}
        ${slice("ipcMain.handle(\n    'player-set-queue'", '// Replaces the queue in position 1')}
        globalThis.probe = {
            endProcess: () => {
                suppressRendererPlaybackEvents = true;
                playbackEventGeneration += 1;
            },
            loadFailed: () => loadFailed,
            suppressed: () => suppressRendererPlaybackEvents,
        };`,
        { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
    );
    const calls = [];
    const errors = [];
    const mpvProcess = new EventEmitter();
    const mpv = {
        clearPlaylist: async () => calls.push('clear'),
        goToPosition: (time) => {
            calls.push(`seek ${time}`);
            return seek();
        },
        isRunning: () => true,
        load: (url, mode) => {
            calls.push(`${mode} ${url}`);
            return load(url, mode);
        },
        pause: async () => calls.push('pause'),
        play: async () => calls.push('play'),
    };
    const ipc = {};
    let setQueue;
    const context = {
        getMainWindow: () => ({ webContents: { send: (channel) => calls.push(channel) } }),
        getMpvChildProcess: () => mpvProcess,
        getMpvInstance: () => mpv,
        ipcMain: {
            handle: (_channel, handler) => {
                setQueue = (...args) => handler(null, ...args);
            },
            on: (channel, handler) => {
                ipc[channel] = handler;
            },
        },
        mpvLog: ({ action }) => errors.push(action),
        normalizePlaybackStartTime: (time) => time,
    };
    vm.runInNewContext(outputText, context);
    return { calls, errors, ipc, mpvProcess, probe: context.probe, setQueue };
}

test('a failed song load is reported without advancing or stopping the renderer itself', async () => {
    const { calls, errors, mpvProcess, probe, setQueue } = loadSetQueue(async () => {
        throw new Error('unreachable');
    });
    assert.equal(await setQueue('a', 'b', false, 42), 'load-failed');
    assert.deepEqual(calls, ['replace a']);
    assert.deepEqual(errors, ['Failed to load current song']);
    assert.equal(probe.loadFailed(), true);
    assert.equal(probe.suppressed(), false);
    assert.equal(mpvProcess.listenerCount('exit'), 0);
});

test('a loaded song keeps its restored position and paused state', async () => {
    const { calls, mpvProcess, probe, setQueue } = loadSetQueue(async () => {});
    assert.equal(await setQueue('a', 'b', true, 42), 'loaded');
    assert.deepEqual(calls, ['replace a', 'append b', 'seek 42', 'pause']);
    assert.equal(probe.suppressed(), false);
    assert.equal(mpvProcess.listenerCount('exit'), 0);
});

test('a superseded load neither fails nor touches what replaced it', async () => {
    for (const outcome of ['resolve', 'reject']) {
        const settle = {};
        const { calls, errors, probe, setQueue } = loadSetQueue((url) =>
            url === 'a'
                ? new Promise((resolve, reject) => Object.assign(settle, { reject, resolve }))
                : Promise.resolve(),
        );
        const song = setQueue('a', 'b', true, 42);
        assert.equal(await setQueue('radio', undefined, false), 'loaded');
        settle[outcome](new Error('aborted'));
        assert.equal(await song, 'not-loaded');
        assert.deepEqual(calls, ['replace a', 'replace radio', 'play']);
        assert.deepEqual(errors, []);
        assert.equal(probe.suppressed(), false);
    }
});

test('a pause during a slow load is not overridden when the load finishes', async () => {
    let finish;
    const { calls, ipc, setQueue } = loadSetQueue(
        () =>
            new Promise((resolve) => {
                finish = resolve;
            }),
    );
    const pending = setQueue('a', undefined, false);
    await ipc['player-pause']();
    finish();
    assert.equal(await pending, 'loaded');
    assert.deepEqual(calls, ['replace a', 'pause', 'pause']);
});

test('mpv exiting during any queue step releases the sync so recovery can run', async () => {
    const never = () => new Promise(() => {});
    const { createMpvQueueSyncCoordinator } =
        await import('../../src/shared/utils/mpv-queue-sync.ts');
    for (const [load, seek] of [
        [never],
        [(_url, mode) => (mode === 'append' ? never() : Promise.resolve())],
        [async () => {}, never],
    ]) {
        const { calls, errors, mpvProcess, probe, setQueue } = loadSetQueue(load, seek);
        const coordinator = createMpvQueueSyncCoordinator();
        let result;
        coordinator.markReady(async () => {
            result = await setQueue('a', 'b', false, 42);
            return result === 'loaded';
        });
        await new Promise(setImmediate);
        probe.endProcess();
        mpvProcess.emit('exit');
        coordinator.reset();
        assert.equal(await coordinator.markReady(async () => true), true);
        assert.equal(result, 'not-loaded');
        assert.ok(!calls.includes('play'));
        assert.deepEqual(errors, []);
        assert.equal(probe.suppressed(), true, 'events stay suppressed until mpv is recreated');
        assert.equal(mpvProcess.listenerCount('exit'), 0);
    }
});
