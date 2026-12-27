export interface MpvQueuePlan {
    currentUrl: string;
    nextUrl?: string;
    pause: boolean;
    startTime?: number;
}

export interface MpvQueuePlanInput {
    currentUrl?: string;
    isPlaying: boolean;
    nextUrl?: string;
    startTime?: number;
}

// 'load-failed': mpv could not load the current song and nothing newer replaced the request.
// 'not-loaded': superseded by a newer request, or mpv is not running.
export type MpvSetQueueResult = 'load-failed' | 'loaded' | 'not-loaded';

// `isLatest` is false once a newer sync was requested or the mpv instance was reset.
type QueueSync = (isLatest: () => boolean) => Promise<boolean>;

export const createMpvQueuePlan = (input: MpvQueuePlanInput): MpvQueuePlan | undefined => {
    if (!input.currentUrl) {
        return undefined;
    }

    return {
        currentUrl: input.currentUrl,
        nextUrl: input.nextUrl,
        pause: !input.isPlaying,
        startTime: input.startTime,
    };
};

export const createMpvQueueSyncCoordinator = () => {
    let isReady = false;
    let pendingSync: QueueSync | undefined;
    let syncChain = Promise.resolve(false);
    let latestSync = 0;
    let instance = 0;

    const run = (sync: QueueSync) => {
        const syncId = ++latestSync;
        const syncInstance = instance;
        const start = () =>
            syncInstance === instance ? sync(() => syncId === latestSync) : Promise.resolve(false);
        syncChain = syncChain.then(start, start);
        return syncChain;
    };

    return {
        markReady(syncLatest: QueueSync) {
            isReady = true;
            const sync = pendingSync ?? syncLatest;
            pendingSync = undefined;
            return run(sync);
        },
        request(sync: QueueSync) {
            if (!isReady) {
                pendingSync = sync;
                return Promise.resolve(false);
            }

            return run(sync);
        },
        reset() {
            isReady = false;
            pendingSync = undefined;
            latestSync += 1;
            instance += 1;
        },
    };
};
