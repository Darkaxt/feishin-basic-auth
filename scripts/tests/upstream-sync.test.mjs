/* eslint-disable @typescript-eslint/explicit-function-return-type -- Node runs these JavaScript tests directly. */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);

test('skip forward caps the seek in seconds while keeping the timestamp store synchronized', () => {
    const file = 'src/renderer/store/player.store.ts';
    const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    let expression;
    const visit = (node) => {
        if (
            ts.isPropertyAssignment(node) &&
            node.name.getText(ast) === 'mediaSkipForward' &&
            ts.isArrowFunction(node.initializer)
        )
            expression = node.initializer.getText(ast);
        ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.ok(expression);
    const code = ts.transpileModule(`const skip = ${expression};`, {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    for (const [timestamp, offset, expected] of [
        [10, undefined, 15],
        [98, 5, 99],
        [99, 30, 99],
    ]) {
        let stored;
        let sought;
        const skip = vm.runInNewContext(`${code}\nskip`, {
            eventEmitter: {
                emit: (_event, payload) => {
                    sought = payload.timestamp;
                },
            },
            get: () => ({
                getCurrentSong: () => ({ duration: 100000 }),
            }),
            setTimestampStore: (value) => {
                stored = value;
            },
            useSettingsStore: {
                getState: () => ({ general: { skipButtons: { skipForwardSeconds: 5 } } }),
            },
            useTimestampStoreBase: { getState: () => ({ timestamp }) },
        });
        skip(offset);
        assert.equal(sought, expected);
        assert.equal(stored, expected);
    }
});
const lyricUtils = await import('../../src/shared/utils/lyrics.ts');
const lidaclips = await import('../../src/shared/utils/lidaclips.ts');
const songAvailability = await import('../../src/shared/utils/song-availability.ts');
const capturePermissions =
    await import('../../src/main/features/core/visualizer/capture-permissions.ts');

test('Electron permission handlers permit LAN and fonts while denying unrelated permissions', () => {
    const source = readFileSync(new URL('../../src/main/index.ts', import.meta.url), 'utf8');
    const start = source.indexOf('const ALLOWED_PERMISSIONS =');
    const end = source.indexOf('session.defaultSession.webRequest.onHeadersReceived', start);
    assert.ok(start >= 0 && end > start, 'permission registration is present');
    let check;
    let request;
    const ownContents = { getURL: () => 'file:///C:/Feishin/index.html' };
    let visualizerVisible = false;
    const registration = ts.transpileModule(source.slice(start, end), {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(registration, {
        canHandleVisualizerDisplayMedia: () => visualizerVisible,
        isVisualizerCapturePermissionAllowed:
            capturePermissions.isVisualizerCapturePermissionAllowed,
        mainWindow: { webContents: ownContents },
        session: {
            defaultSession: {
                setPermissionCheckHandler: (handler) => {
                    check = handler;
                },
                setPermissionRequestHandler: (handler) => {
                    request = handler;
                },
            },
        },
    });
    for (const permission of [
        'local-fonts',
        'local-network',
        'local-network-access',
        'loopback-network',
        'camera',
        'microphone',
        'geolocation',
        'notifications',
    ]) {
        const expected = permission.startsWith('local-') || permission === 'loopback-network';
        assert.equal(check(null, permission), expected, permission);
        let granted;
        request(null, permission, (value) => {
            granted = value;
        });
        assert.equal(granted, expected, permission);
    }
    const details = {
        isMainFrame: true,
        mediaTypes: [],
        requestingUrl: 'file:///C:/Feishin/index.html',
    };
    let fullscreenGranted;
    request(
        ownContents,
        'fullscreen',
        (value) => {
            fullscreenGranted = value;
        },
        details,
    );
    assert.equal(fullscreenGranted, true, 'F11 must reach native fullscreen');
    assert.equal(check(ownContents, 'fullscreen', 'file:///', details), true);
    assert.equal(check({}, 'fullscreen', 'file:///', details), false);
    assert.equal(
        check(ownContents, 'fullscreen', 'file:///', { ...details, isMainFrame: false }),
        false,
    );
    assert.equal(
        check(ownContents, 'fullscreen', 'file:///', {
            ...details,
            requestingUrl: 'https://other.example/',
        }),
        false,
    );
    assert.equal(check(ownContents, 'automatic-fullscreen', 'file:///', details), false);
    assert.equal(check(ownContents, 'media', 'file:///', details), false);
    visualizerVisible = true;
    assert.equal(check(ownContents, 'media', 'file:///', details), true);
    assert.equal(check({}, 'media', 'file:///', details), false);
    let captureGranted;
    request(
        ownContents,
        'media',
        (value) => {
            captureGranted = value;
        },
        details,
    );
    assert.equal(captureGranted, true);
    request(
        ownContents,
        'media',
        (value) => {
            captureGranted = value;
        },
        { ...details, mediaTypes: ['audio'] },
    );
    assert.equal(captureGranted, false);
});

function loadQueueStore() {
    const emitter = new EventEmitter();
    const types = loadSource('src/shared/types/types.ts', {
        '/@/shared/types/domain-types': { LibraryItem: {} },
    });
    const settings = { general: { resume: true, upNextQueue: true }, playback: {} };
    const { usePlayerStoreBase: store } = loadSource('src/renderer/store/player.store.ts', {
        '/@/renderer/events/event-emitter': { eventEmitter: emitter },
        '/@/renderer/features/radio/hooks/use-radio-player': {
            useRadioStore: { getState: () => ({}) },
        },
        '/@/renderer/lib/zustand': { createSelectors: (value) => value },
        '/@/renderer/store/settings.store': { useSettingsStore: { getState: () => settings } },
        '/@/renderer/store/timestamp.store': {
            setTimestamp: () => {},
            useTimestampStoreBase: { getState: () => ({ timestamp: 0 }) },
        },
        '/@/renderer/store/utils': {
            playerStoreStorage: { getItem: () => null, setItem: () => {} },
        },
        '/@/renderer/utils/shuffle': { shuffleInPlace: (items) => items },
        '/@/shared/types/types': types,
        '/@/shared/utils/lidaclips': lidaclips,
        '/@/shared/utils/song-availability': songAvailability,
    });
    return { emitter, store, types };
}

function loadSource(path, mocks = {}, globals = {}, exposed = '') {
    const source = `${readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')}
${exposed}`;
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: {
            esModuleInterop: true,
            jsx: ts.JsxEmit.ReactJSX,
            module: ts.ModuleKind.CommonJS,
        },
        fileName: path,
    });
    const module = { exports: {} };
    vm.runInNewContext(
        outputText,
        {
            exports: module.exports,
            module,
            ...globals,
            require: (id) => {
                if (id in mocks) return mocks[id];
                if (id.startsWith('/@/shared/components/') || id === '/@/i18n/i18n') return {};
                if (id.startsWith('/@/')) throw new Error(`Missing test dependency: ${id}`);
                return require(id);
            },
        },
        { filename: path },
    );
    return module.exports;
}

test('whole-second LRC timestamps retain translations and fractional precision', () => {
    assert.deepEqual(
        lyricUtils.parseLyricsForDisplay(
            '[00:01]Original\n[00:01]Translation\n[00:02.12]Next\n[00:03.123]Last',
        ),
        [
            { startMs: 1000, text: 'Original_BREAK_Translation' },
            { startMs: 2120, text: 'Next' },
            { startMs: 3123, text: 'Last' },
        ],
    );
});

test('Up Next integrates with paused clip advancement and unavailable-song recovery', () => {
    const { emitter, store, types } = loadQueueStore();
    store.getState().setQueue([{ id: 'current' }, { id: 'later' }]);
    store.getState().addToQueueByType([{ id: 'next' }], types.Play.NEXT);
    assert.deepEqual(
        Array.from(store.getState().getQueueOrder().items, (item) => item.id),
        ['current', 'next', 'later'],
    );
    store.getState().mediaAutoNext({ keepPaused: true });
    assert.equal(store.getState().getCurrentSong().id, 'next');
    assert.equal(store.getState().player.status, types.PlayerStatus.PAUSED);
    assert.equal(store.getState().queue.priority.length, 0);
    store.getState().addToQueueByType([{ id: 'replacement' }], types.Play.NEXT);
    let synchronizations = 0;
    emitter.on('PLAYER_QUEUE_SYNC', () => {
        synchronizations += 1;
    });
    store.getState().removeUnavailableSong(store.getState().getCurrentSong()._uniqueId);
    assert.equal(store.getState().getCurrentSong().id, 'replacement');
    assert.equal(store.getState().player.status, types.PlayerStatus.PAUSED);
    assert.equal(synchronizations, 1);
    assert.equal(store.getState().queue.priority.length, 0);
});

test('play reloads the track only when playback was stopped', () => {
    const { emitter, store } = loadQueueStore();
    store.getState().setQueue([{ id: 'current' }]);
    let plays = 0;
    emitter.on('PLAYER_PLAY', () => {
        plays += 1;
    });
    store.getState().mediaPause();
    store.getState().mediaPlay();
    assert.equal(plays, 0, 'resuming from pause must not reload');
    store.getState().mediaStop({ reset: false });
    store.getState().mediaPlay();
    assert.equal(plays, 1);
});

test('stop and play identify the current song in shuffled order', () => {
    const { emitter, store, types } = loadQueueStore();
    store.getState().setQueue([{ id: 'a' }, { id: 'b' }]);
    store.setState((state) => ({
        ...state,
        player: { ...state.player, index: 0, shuffle: types.PlayerShuffle.TRACK },
        queue: { ...state.queue, shuffled: [1, 0] },
    }));
    const current = store.getState().getCurrentSong();
    assert.equal(current.id, 'b');
    const events = [];
    emitter.on('PLAYER_STOP', ({ id }) => events.push(id));
    emitter.on('PLAYER_PLAY', ({ id }) => events.push(id));
    store.getState().mediaStop({ reset: false });
    store.getState().mediaPlay();
    assert.deepEqual(events, [current._uniqueId, current._uniqueId]);
});

function loadMpvEngine(queueSync, { getSongUrl, playerState, radioUrl, setQueue }) {
    return loadSource(
        'src/renderer/features/player/audio-player/engine/mpv-player-engine.tsx',
        {
            './player-handoff': {},
            '/@/renderer/events/event-emitter': {},
            '/@/renderer/features/player/audio-player/hooks/use-player-events': {},
            '/@/renderer/features/player/audio-player/hooks/use-stream-url': { getSongUrl },
            '/@/renderer/features/radio/hooks/use-radio-player': {
                useRadioStore: { getState: () => ({ currentStreamUrl: radioUrl() }) },
            },
            '/@/renderer/features/settings/components/playback/mpv-properties': {},
            '/@/renderer/store': { usePlayerStore: { getState: playerState } },
            '/@/renderer/store/full-screen-player.store': {},
            '/@/renderer/utils/logger': {},
            '/@/shared/types/types': { PlayerStatus: { PLAYING: 'playing' } },
            '/@/shared/utils/lidaclips': {},
            '/@/shared/utils/mpv-queue-sync': queueSync,
            '/@/shared/utils/playback-restore': {},
            'is-electron': () => true,
            react: {},
            'react/jsx-runtime': {},
        },
        { window: { api: { mpvPlayer: { setQueue } } } },
        'export { replaceMpvQueue };',
    );
}

test('a failed load stops playback only while it is still the current request', async () => {
    const queueSync = await import('../../src/shared/utils/mpv-queue-sync.ts');
    for (const [movedOn, outcome] of [
        [null, 'load-failed'],
        ['next', 'load-failed'],
        ['next', 'loaded'],
        ['radio', 'load-failed'],
        ['reset', 'load-failed'],
        ['reset', 'loaded'],
    ]) {
        const settle = [];
        const stops = [];
        let radioUrl = null;
        let currentSong = { _uniqueId: 'a', id: 'a' };
        const { replaceMpvQueue } = loadMpvEngine(queueSync, {
            getSongUrl: async (song) => song.id,
            playerState: () => ({
                getPlayerData: () => ({ currentSong, status: 'playing' }),
                mediaStop: (options) => stops.push({ ...options }),
            }),
            radioUrl: () => radioUrl,
            setQueue: () => new Promise((resolve) => settle.push(resolve)),
        });
        const coordinator = queueSync.createMpvQueueSyncCoordinator();
        const sync = (isLatest) => replaceMpvQueue({}, isLatest);
        const first = coordinator.markReady(sync);
        await new Promise(setImmediate);
        let second;
        if (movedOn === 'next') {
            currentSong = { _uniqueId: 'b', id: 'b' };
            second = coordinator.request(sync);
        }
        if (movedOn === 'radio') radioUrl = 'station';
        if (movedOn === 'reset') coordinator.reset();
        settle[0](outcome);
        assert.equal(await first, false, `${movedOn} ${outcome}`);
        assert.deepEqual(stops, movedOn ? [] : [{ reset: false }], `moved on: ${movedOn}`);
        if (second) {
            await new Promise(setImmediate);
            settle[1]('loaded');
            assert.equal(await second, true);
        }
    }
});

test('a sync overtaken while its stream URL resolves never reaches mpv', async () => {
    const queueSync = await import('../../src/shared/utils/mpv-queue-sync.ts');
    for (const movedOn of ['next', 'radio', 'reset']) {
        const urls = [];
        const loads = [];
        let radioUrl = null;
        let currentSong = { _uniqueId: 'a', id: 'a' };
        const { replaceMpvQueue } = loadMpvEngine(queueSync, {
            getSongUrl: () => new Promise((resolve) => urls.push(resolve)),
            playerState: () => ({
                getPlayerData: () => ({ currentSong, status: 'playing' }),
            }),
            radioUrl: () => radioUrl,
            setQueue: async (url) => {
                loads.push(url);
                return 'loaded';
            },
        });
        const coordinator = queueSync.createMpvQueueSyncCoordinator();
        const sync = (isLatest) => replaceMpvQueue({}, isLatest);
        const first = coordinator.markReady(sync);
        await new Promise(setImmediate);
        let second;
        if (movedOn === 'radio') radioUrl = 'station';
        else {
            currentSong = { _uniqueId: 'b', id: 'b' };
            if (movedOn === 'reset') {
                coordinator.reset();
                second = coordinator.markReady(sync);
            } else second = coordinator.request(sync);
        }
        urls[0]('a');
        assert.equal(await first, false, movedOn);
        await new Promise(setImmediate);
        assert.deepEqual(loads, [], movedOn);
        if (second) {
            urls[1]('b');
            assert.equal(await second, true);
            assert.deepEqual(loads, ['b']);
        }
    }
});

test('radio reloads into a recreated mpv and stops the shared player when it fails', async () => {
    const effects = [];
    const loads = [];
    const stops = [];
    let ready = true;
    let result = 'loaded';
    let state;
    const { useRadioAudioInstance, useRadioStore } = loadSource(
        'src/renderer/features/radio/hooks/use-radio-player.ts',
        {
            '/@/renderer/features/player/audio-player/hooks/use-player-events': {
                usePlayerEvents: () => {},
            },
            '/@/renderer/store': {
                useMpvInitialized: () => ready,
                usePlaybackType: () => 'local',
                usePlayerStoreBase: {
                    getState: () => ({
                        mediaPlay: () => {},
                        mediaStop: (options) => stops.push({ ...options }),
                    }),
                },
                useSettingsStore: {},
            },
            '/@/renderer/utils/logger': { logger: { debug: () => {} } },
            '/@/shared/types/types': { PlayerStatus: {}, PlayerType: { LOCAL: 'local' } },
            'icecast-metadata-stats': {},
            'is-electron': () => true,
            react: { useEffect: (effect, deps) => effects.push({ deps, effect }) },
            'zustand/traditional': {
                createWithEqualityFn: (create) => {
                    const set = (next) => {
                        state = {
                            ...state,
                            ...(typeof next === 'function' ? next(state) : next),
                        };
                    };
                    state = create(set);
                    const useStore = (select) => (select ? select(state) : state);
                    useStore.getState = () => state;
                    return useStore;
                },
            },
        },
        {
            window: {
                api: {
                    mpvPlayer: {
                        pause: () => {},
                        setQueue: async (...args) => {
                            loads.push(args);
                            return result;
                        },
                    },
                },
            },
        },
    );
    const render = () => {
        useRadioAudioInstance();
        return effects.at(-1);
    };
    useRadioStore.getState().actions.play('station', 'Station');
    const before = render();
    before.effect();
    ready = false;
    render().effect();
    assert.equal(loads.length, 1, 'no load while mpv is being recreated');
    ready = true;
    result = 'load-failed';
    const after = render();
    assert.notDeepEqual(effects.at(-2).deps, after.deps, 'readiness re-runs the effect');
    after.effect();
    await new Promise(setImmediate);
    assert.deepEqual(loads, [
        ['station', undefined, false],
        ['station', undefined, false],
    ]);
    assert.equal(useRadioStore.getState().currentStreamUrl, null);
    assert.deepEqual(stops, [{ reset: false }]);
});

test('lyrics events reach subscribers once and detach on unmount', () => {
    const emitter = new EventEmitter();
    let cleanup;
    const { usePlayerEvents } = loadSource(
        'src/renderer/features/player/audio-player/hooks/use-player-events.ts',
        {
            '/@/renderer/events/event-emitter': { eventEmitter: emitter },
            '/@/renderer/store': {},
            react: {
                useEffect: (effect) => {
                    cleanup = effect();
                },
            },
        },
    );
    const received = [];
    usePlayerEvents({ onPlayerLyricsFetched: (payload) => received.push(payload) }, []);
    const payload = { lyrics: { lyrics: 'line' }, offsetMs: 12, synced: false };
    emitter.emit('PLAYER_LYRICS_FETCHED', payload);
    assert.deepEqual(received, [payload]);
    cleanup();
    emitter.emit('PLAYER_LYRICS_FETCHED', payload);
    assert.equal(received.length, 1);
    assert.equal(emitter.listenerCount('PLAYER_LYRICS_FETCHED'), 0);
});

test('MPV startup preserves queued resume and gates controls until ready', async () => {
    for (const cancelled of [false, true]) {
        const effects = [];
        const calls = [];
        let playerEvents;
        let resolveInitialization;
        let signalStarted;
        let initialized = false;
        const started = new Promise((resolve) => {
            signalStarted = resolve;
        });
        const initialization = new Promise((resolve) => {
            resolveInitialization = resolve;
        });
        const mpv = {
            initialize: () => {
                signalStarted();
                return initialization;
            },
            isRunning: async () => false,
            mute: () => calls.push('mute'),
            pause: () => calls.push('pause'),
            play: () => calls.push('play'),
            quit: () => calls.push('quit'),
            setProperties: () => calls.push('properties'),
            setQueue: (...args) => {
                calls.push(args);
                return Promise.resolve('loaded');
            },
            volume: () => calls.push('volume'),
        };
        const queueSync = await import('../../src/shared/utils/mpv-queue-sync.ts');
        const restore = await import('../../src/shared/utils/playback-restore.ts');
        const currentSong = { _uniqueId: 'song-1', id: 'song-1' };
        const store = {
            setMpvInitialized: (ready) => {
                initialized = ready;
            },
            useMpvInitialized: () => initialized,
            usePlaybackSettings: () => ({ transcode: {} }),
            usePlayerActions: () => ({}),
            usePlayerHydrated: () => true,
            usePlayerSong: () => currentSong,
            usePlayerStore: {
                getState: () => ({ getPlayerData: () => ({ currentSong, status: 'paused' }) }),
            },
            useSettingsStore: (select) =>
                select({ playback: { mpvExtraParameters: [], mpvProperties: {} } }),
            useTimestampStoreBase: { getState: () => ({ timestamp: 96 }) },
        };
        store.useSettingsStore.getState = () => ({ playback: {} });
        const { MpvPlayerEngine } = loadSource(
            'src/renderer/features/player/audio-player/engine/mpv-player-engine.tsx',
            {
                './player-handoff': { playerHandoff: { pendingLocalSeek: -1 } },
                '/@/renderer/events/event-emitter': {},
                '/@/renderer/features/player/audio-player/hooks/use-player-events': {
                    usePlayerEvents: (value) => {
                        playerEvents = value;
                    },
                },
                '/@/renderer/features/player/audio-player/hooks/use-stream-url': {
                    getSongUrl: async () => 'stream',
                },
                '/@/renderer/features/radio/hooks/use-radio-player': {
                    useRadioStore: { getState: () => ({}) },
                },
                '/@/renderer/features/settings/components/playback/mpv-audio-filters': {
                    buildMpvAudioFilters: () => '',
                },
                '/@/renderer/features/settings/components/playback/mpv-properties': {
                    getMpvProperties: () => ({}),
                },
                '/@/renderer/store': store,
                '/@/renderer/store/full-screen-player.store': {},
                '/@/renderer/utils/logger': { logger: { error: () => {} } },
                '/@/shared/types/types': { PlayerStatus: { PLAYING: 'playing' } },
                '/@/shared/utils/lidaclips': {},
                '/@/shared/utils/mpv-queue-sync': queueSync,
                '/@/shared/utils/playback-restore': restore,
                'is-electron': () => true,
                react: {
                    useEffect: (fn) => effects.push(fn),
                    useImperativeHandle: () => {},
                    useRef: (current) => ({ current }),
                    useState: (value) => [value, () => {}],
                },
                'react/jsx-runtime': { jsx: () => null },
            },
            { queueMicrotask, window: { api: { mpvPlayer: mpv } } },
        );
        MpvPlayerEngine({ playerStatus: 'paused', speed: 1, volume: 75 });
        const cleanup = effects[1]();
        await started;
        for (const effect of effects.slice(2, 7)) effect();
        assert.deepEqual(calls, []);
        playerEvents.onPlayerPlay({ id: 'song-1', index: 0 });
        if (cancelled) cleanup();
        resolveInitialization();
        await new Promise(setImmediate);
        assert.equal(initialized, !cancelled);
        assert.deepEqual(calls, cancelled ? ['quit'] : [['stream', undefined, true, 96]]);
        if (!cancelled) cleanup();
    }
});

test('MPV waits for persisted player hydration before startup queue sync', async () => {
    const effects = [];
    const calls = [];
    let initialized = false;
    const mpv = {
        initialize: async () => calls.push('initialize'),
        isRunning: async () => false,
        quit: () => calls.push('quit'),
        setProperties: () => calls.push('properties'),
        setQueue: () => {
            calls.push('queue');
            return Promise.resolve('loaded');
        },
    };
    const store = {
        setMpvInitialized: (ready) => {
            initialized = ready;
        },
        useMpvInitialized: () => initialized,
        usePlaybackSettings: () => ({ transcode: {} }),
        usePlayerActions: () => ({}),
        usePlayerHydrated: () => false,
        usePlayerSong: () => undefined,
        usePlayerStore: {
            getState: () => ({
                getPlayerData: () => ({ currentSong: undefined, status: 'paused' }),
            }),
        },
        useSettingsStore: (select) =>
            select({ playback: { mpvExtraParameters: [], mpvProperties: {} } }),
        useTimestampStoreBase: { getState: () => ({ timestamp: 96 }) },
    };
    store.useSettingsStore.getState = () => ({ playback: {} });
    const { MpvPlayerEngine } = loadSource(
        'src/renderer/features/player/audio-player/engine/mpv-player-engine.tsx',
        {
            './player-handoff': { playerHandoff: { pendingLocalSeek: -1 } },
            '/@/renderer/events/event-emitter': {},
            '/@/renderer/features/player/audio-player/hooks/use-player-events': {
                usePlayerEvents: () => {},
            },
            '/@/renderer/features/player/audio-player/hooks/use-stream-url': {
                getSongUrl: async () => undefined,
            },
            '/@/renderer/features/radio/hooks/use-radio-player': {
                useRadioStore: { getState: () => ({}) },
            },
            '/@/renderer/features/settings/components/playback/mpv-audio-filters': {
                buildMpvAudioFilters: () => '',
            },
            '/@/renderer/features/settings/components/playback/mpv-properties': {
                getMpvProperties: () => ({}),
            },
            '/@/renderer/store': store,
            '/@/renderer/store/full-screen-player.store': {},
            '/@/renderer/utils/logger': { logger: { error: () => {} } },
            '/@/shared/types/types': { PlayerStatus: { PLAYING: 'playing' } },
            '/@/shared/utils/lidaclips': {},
            '/@/shared/utils/mpv-queue-sync':
                await import('../../src/shared/utils/mpv-queue-sync.ts'),
            '/@/shared/utils/playback-restore':
                await import('../../src/shared/utils/playback-restore.ts'),
            'is-electron': () => true,
            react: {
                useEffect: (fn) => effects.push(fn),
                useImperativeHandle: () => {},
                useRef: (current) => ({ current }),
                useState: (value) => [value, () => {}],
            },
            'react/jsx-runtime': { jsx: () => null },
        },
        { queueMicrotask, window: { api: { mpvPlayer: mpv } } },
    );

    MpvPlayerEngine({ playerStatus: 'paused', speed: 1, volume: 75 });
    const cleanup = effects[1]();
    await new Promise(setImmediate);
    const initializedBeforeHydration = calls.includes('initialize');
    cleanup?.();

    assert.equal(initializedBeforeHydration, false);
});

function loadLyricsExport(formValues) {
    const utils = loadSource('src/renderer/features/lyrics/api/lyrics-utils.ts', {
        '/@/shared/types/domain-types': {},
    });
    let displayed;
    const exports = loadSource('src/renderer/features/lyrics/components/lyrics-export-form.tsx', {
        '/@/renderer/features/lyrics/api/lyrics-utils': utils,
        '/@/shared/hooks/use-form': {
            useForm: () => ({ getInputProps: () => ({}), values: formValues }),
        },
        '/@/shared/utils/lyrics': lyricUtils,
        '@mantine/modals': {},
        react: {
            useCallback: (fn) => fn,
            useMemo: (fn) => {
                displayed = fn();
                return displayed;
            },
        },
        'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
        'react/jsx-runtime': { jsx: () => null, jsxs: () => null },
    });
    return { ...exports, displayed: () => displayed };
}

test('shared LRC serialization preserves translated lines and offsets', () => {
    const { lyricsMetadataToLrc } = loadLyricsExport({});
    const lyrics = {
        artist: 'Artist',
        lyrics: [{ startMs: 1000, text: 'Original\nTranslation' }],
        name: 'Track',
        offsetMs: 50,
    };
    assert.match(lyricsMetadataToLrc(lyrics, 150, true), /\[offset:200\]/);
    assert.match(lyricsMetadataToLrc(lyrics, 150, true), /Original\nTranslation/);
    assert.equal(lyricsMetadataToLrc(lyrics, 0, false), 'Original\nTranslation\n');
});

test('export preview uses edited form values instead of initial props', () => {
    const form = loadLyricsExport({ offsetMs: 300, synced: false });
    const lyrics = { artist: 'Artist', lyrics: [{ startMs: 1000, text: 'Line' }], name: 'Track' };
    form.LyricsExportForm({ lyrics, offsetMs: 0, synced: true });
    assert.equal(form.displayed(), 'Line\n');
    const syncedForm = loadLyricsExport({ offsetMs: 300, synced: true });
    syncedForm.LyricsExportForm({ lyrics, offsetMs: 0, synced: true });
    assert.match(syncedForm.displayed(), /\[offset:300\]/);
});

test('hydrated current songs refresh without emitting a seek that resets restoration', async () => {
    const fetched = [];
    const emitter = new EventEmitter();
    const seeks = [];
    emitter.on('PLAYER_SEEK_TO_TIMESTAMP', (payload) => seeks.push(payload));
    let hydrated = false;
    let song = { _serverId: 'server', _uniqueId: 'a1', id: 'a' };
    const { useUpdateCurrentSong } = loadSource(
        'src/renderer/features/player/hooks/use-update-current-song.ts',
        {
            '/@/renderer/api': {},
            '/@/renderer/api/query-keys': { queryKeys: { songs: { detail: () => ['song'] } } },
            '/@/renderer/events/event-emitter': { eventEmitter: emitter },
            '/@/renderer/features/player/audio-player/hooks/use-player-events': {
                usePlayerEvents: () => {},
            },
            '/@/renderer/store/player.store': {
                usePlayerActions: () => ({}),
                usePlayerHydrated: () => hydrated,
                usePlayerSong: () => song,
                usePlayerStore: { getState: () => ({ player: { index: 0 } }) },
            },
            '/@/renderer/utils/logger': {},
            '/@/shared/types/types': { PlayerStyle: { CROSSFADE: 'crossfade' } },
            '/@/shared/utils/song-availability': {},
            '@tanstack/react-query': {
                useQueryClient: () => ({
                    fetchQuery: async () => {
                        fetched.push(song.id);
                    },
                }),
            },
            react: { useCallback: (fn) => fn, useEffect: (fn) => fn() },
        },
    );
    useUpdateCurrentSong();
    assert.deepEqual(fetched, []);
    hydrated = true;
    useUpdateCurrentSong();
    song = { ...song, _uniqueId: 'b1', id: 'b' };
    useUpdateCurrentSong();
    await Promise.resolve();
    assert.deepEqual(fetched, ['a', 'b']);
    assert.deepEqual(seeks, []);
});

test('seek events deliver repeated timestamps and detach on unmount', () => {
    const emitter = new EventEmitter();
    let cleanup;
    const { usePlayerEvents } = loadSource(
        'src/renderer/features/player/audio-player/hooks/use-player-events.ts',
        {
            '/@/renderer/events/event-emitter': { eventEmitter: emitter },
            '/@/renderer/store': {},
            react: {
                useEffect: (effect) => {
                    cleanup = effect();
                },
            },
        },
    );
    const received = [];
    usePlayerEvents({ onPlayerSeekToTimestamp: ({ timestamp }) => received.push(timestamp) }, []);
    emitter.emit('PLAYER_SEEK_TO_TIMESTAMP', { timestamp: 96 });
    emitter.emit('PLAYER_SEEK_TO_TIMESTAMP', { timestamp: 96 });
    assert.deepEqual(received, [96, 96]);
    cleanup();
    emitter.emit('PLAYER_SEEK_TO_TIMESTAMP', { timestamp: 0 });
    assert.deepEqual(received, [96, 96]);
    assert.equal(emitter.listenerCount('PLAYER_SEEK_TO_TIMESTAMP'), 0);
});

test('desktop panel predicates include clips and exclude mobile-only tabs', () => {
    for (const [path, name] of [
        [
            'src/renderer/features/player/components/full-screen-player-queue.tsx',
            'isDesktopPanelOpen',
        ],
        ['src/renderer/features/player/components/full-screen-player.tsx', 'hasActiveModule'],
    ]) {
        const source = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
        const ast = ts.createSourceFile(
            path,
            source,
            ts.ScriptTarget.Latest,
            true,
            ts.ScriptKind.TSX,
        );
        let expression;
        const visit = (node) => {
            if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name)
                expression = node.initializer.getText(ast);
            ts.forEachChild(node, visit);
        };
        visit(ast);
        const code = ts.transpileModule(`const predicate = ${expression};`, {
            compilerOptions: { target: ts.ScriptTarget.ES2022 },
        }).outputText;
        for (const [activeTab, expected] of [
            ['clips', true],
            ['queue', true],
            ['visualizer', true],
            ['player', false],
            ['', false],
        ]) {
            const result = vm.runInNewContext(
                `${code}\ntypeof predicate === 'function' ? predicate(activeTab, true) : predicate`,
                { activeTab },
            );
            assert.equal(result, expected, `${name}: ${activeTab}`);
        }
    }
});
