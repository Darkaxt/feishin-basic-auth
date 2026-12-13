import type { WindowPresentation } from '/@/shared/types/mini-player';

import { create } from 'zustand';

import { useMiniPlayerStore } from '/@/renderer/store/mini-player.store';

// Owned by the native window. Chromium cannot tell us this itself because background
// throttling is disabled for playback, so the page always reports itself as visible.
export const useWindowPresentationStore = create<WindowPresentation>(() => ({
    visible: true,
}));

// True while the window is on screen (normal or mini presentation).
export const useIsWindowPresented = () => useWindowPresentationStore((state) => state.visible);

// True while the full desktop layout is on screen. The mini player keeps the desktop tree
// mounted but hidden, so continuous visuals there (visualizers, lyrics, clips) must stop.
export const useIsDesktopPresented = () => {
    const visible = useWindowPresentationStore((state) => state.visible);
    const mini = useMiniPlayerStore((state) => state.active);
    return visible && !mini;
};

export const isDesktopPresented = () =>
    useWindowPresentationStore.getState().visible && !useMiniPlayerStore.getState().active;
