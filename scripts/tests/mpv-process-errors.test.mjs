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
        /replaceMpvQueue\(transcode, \{[\s\S]*isPlaying:\s*recoveryPosition\?\.isPlaying/,
    );
    assert.match(
        source,
        /isPlaying:\s*options\?\.isPlaying \?\? playerData\.status === PlayerStatus\.PLAYING/,
    );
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
function loadSetQueue(load) {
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
        let setQueueGeneration = 0;
        ${slice('const sendRendererPlaybackEvent', 'type NodeMpvError')}
        ${slice('const loadUntilExit', 'const quit = async')}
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
        goToPosition: async (time) => calls.push(`seek ${time}`),
        isRunning: () => true,
        load: (url, mode) => {
            calls.push(`${mode} ${url}`);
            return load(url, mode);
        },
        pause: async () => calls.push('pause'),
        play: async () => calls.push('play'),
    };
    let setQueue;
    const context = {
        getMainWindow: () => ({ webContents: { send: (channel) => calls.push(channel) } }),
        getMpvChildProcess: () => mpvProcess,
        getMpvInstance: () => mpv,
        ipcMain: {
            handle: (_channel, handler) => {
                setQueue = (...args) => handler(null, ...args);
            },
        },
        mpvLog: ({ action }) => errors.push(action),
        normalizePlaybackStartTime: (time) => time,
    };
    vm.runInNewContext(outputText, context);
    return { calls, errors, mpvProcess, probe: context.probe, setQueue };
}

test('a failed song load stops the renderer instead of advancing the queue', async () => {
    const { calls, errors, mpvProcess, probe, setQueue } = loadSetQueue(async () => {
        throw new Error('unreachable');
    });
    assert.equal(await setQueue('a', 'b', false, 42), false);
    assert.deepEqual(calls, ['replace a', 'renderer-player-stop']);
    assert.deepEqual(errors, ['Failed to load current song']);
    assert.equal(probe.loadFailed(), true);
    assert.equal(probe.suppressed(), false);
    assert.equal(mpvProcess.listenerCount('exit'), 0);
});

test('a loaded song keeps its restored position and paused state', async () => {
    const { calls, mpvProcess, probe, setQueue } = loadSetQueue(async () => {});
    assert.equal(await setQueue('a', 'b', true, 42), true);
    assert.deepEqual(calls, ['replace a', 'append b', 'seek 42', 'pause']);
    assert.equal(probe.suppressed(), false);
    assert.equal(mpvProcess.listenerCount('exit'), 0);
});

test('a load aborted by a newer one is not reported as a failure', async () => {
    let abortFirst;
    const { calls, errors, probe, setQueue } = loadSetQueue((url) =>
        url === 'a'
            ? new Promise((_resolve, reject) => {
                  abortFirst = reject;
              })
            : Promise.resolve(),
    );
    const first = setQueue('a', undefined, false);
    const second = setQueue('b', undefined, false);
    abortFirst(new Error('aborted'));
    assert.equal(await first, false);
    assert.equal(await second, true);
    assert.ok(!calls.includes('renderer-player-stop'));
    assert.deepEqual(errors, []);
    assert.equal(probe.suppressed(), false);
});

test('mpv exiting during a load releases the queue sync without stopping recovery', async () => {
    const { calls, errors, mpvProcess, probe, setQueue } = loadSetQueue(
        () => new Promise(() => {}),
    );
    const pending = setQueue('a', undefined, false);
    probe.endProcess();
    mpvProcess.emit('exit');
    assert.equal(await pending, false);
    assert.deepEqual(calls, ['replace a']);
    assert.deepEqual(errors, []);
    assert.equal(probe.suppressed(), true, 'events stay suppressed until mpv is recreated');
});
