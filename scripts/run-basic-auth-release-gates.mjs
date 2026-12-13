import { spawnSync } from 'node:child_process';

const full = process.argv.includes('--full');

const commands = [
    [
        'node',
        [
            '--test',
            'scripts/tests/mini-player.test.mjs',
            'scripts/tests/mini-player-renderer.test.mjs',
            'scripts/tests/mini-player-layout-width.test.mjs',
            'scripts/tests/system-accent.test.mjs',
            'scripts/tests/playback-gpu.test.mjs',
        ],
    ],
    ['node', ['--test', 'scripts/tests/upstream-sync.test.mjs']],
    ['node', ['--test', 'scripts/tests/upstream-library.test.mjs']],
    ['node', ['--test', 'scripts/tests/artist-library-relations.test.mjs']],
    ['node', ['--test', 'scripts/tests/playlist-reorder.test.mjs']],
    ['node', ['--test', 'scripts/tests/proxy-auth.test.mjs']],
    ['node', ['--test', 'scripts/tests/native-image.test.mjs']],
    ['node', ['--test', 'scripts/tests/navidrome-session.test.mjs']],
    ['node', ['--test', 'scripts/tests/packaging-collector-lifecycle.test.mjs']],
    ['node', ['--test', 'scripts/tests/lidaclips.test.mjs']],
    ['node', ['--test', 'scripts/tests/default-playback.test.mjs']],
    ['node', ['--test', 'scripts/tests/fork-updater.test.mjs']],
    ['node', ['--test', 'scripts/tests/product-naming.test.mjs']],
    ['node', ['--test', 'scripts/tests/playback-restore.test.mjs']],
    ['node', ['--test', 'scripts/tests/mpv-queue-sync.test.mjs']],
    ['node', ['--test', 'scripts/tests/mpv-binary.test.mjs']],
    ['node', ['--test', 'scripts/tests/mpv-runtime.test.mjs']],
    ['node', ['--test', 'scripts/tests/visualizer-permissions.test.mjs']],
    ['node', ['--test', 'scripts/tests/visualizer-capture-lifecycle.test.mjs']],
    ['node', ['--test', 'scripts/tests/mpv-audio-reconfiguration.test.mjs']],
    ['node', ['--test', 'scripts/tests/visualizer-instance-lifecycle.test.mjs']],
    ['node', ['--test', 'scripts/tests/song-availability.test.mjs']],
    ['node', ['--test', 'scripts/tests/vinyl-artwork.test.mjs']],
    ['node', ['--test', 'scripts/tests/mpv-process-errors.test.mjs']],
    ['node', ['--test', 'scripts/tests/lyrics.test.mjs']],
    ['node', ['--test', 'scripts/tests/lyrics-startup.test.mjs']],
    ['node', ['--test', 'scripts/tests/dependency-security.test.mjs']],
    [
        'node',
        [
            '--test',
            'scripts/tests/fullscreen-controls-autohide.test.mjs',
            'scripts/tests/fullscreen-player-image.test.mjs',
            'scripts/tests/fullscreen-player-metadata.test.mjs',
            'scripts/tests/genre-context-menu.test.mjs',
            'scripts/tests/visualizer-system-audio.test.mjs',
        ],
    ],
    ['corepack', ['pnpm', 'run', 'typecheck:node']],
    ['corepack', ['pnpm', 'run', 'typecheck:web']],
    ['corepack', ['pnpm', 'run', 'lint-code']],
    ['corepack', ['pnpm', 'run', 'lint-styles']],
    ['node', ['scripts/check-basic-auth-secrets.mjs']],
];

if (process.platform === 'win32') {
    commands.unshift(['node', ['scripts/tests/mini-player-runtime.cjs']]);
    commands.unshift(['node', ['scripts/tests/fullscreen-runtime.cjs']]);
}

if (full) {
    commands.push(['node', ['scripts/basic-auth-smoke.mjs']]);
    commands.push(['node', ['scripts/clean-release-dist.mjs']]);
    commands.push(['corepack', ['pnpm', 'run', 'build:electron']]);
    commands.push(['corepack', ['pnpm', 'run', 'build:remote']]);
    commands.push([
        'corepack',
        ['pnpm', 'exec', 'electron-builder', '--win', '--publish', 'never'],
    ]);
    commands.push(['node', ['scripts/normalize-windows-latest-yml.mjs']]);
    commands.push(['node', ['scripts/check-release-artifacts.mjs']]);
}

for (const [command, args] of commands) {
    console.log(`\n> ${command} ${args.join(' ')}`);

    const result =
        process.platform === 'win32' && command === 'corepack'
            ? spawnSync(`corepack ${args.join(' ')}`, {
                  shell: true,
                  stdio: 'inherit',
              })
            : spawnSync(command, args, {
                  stdio: 'inherit',
              });

    if (result.error) {
        console.error(result.error);
    }

    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}
