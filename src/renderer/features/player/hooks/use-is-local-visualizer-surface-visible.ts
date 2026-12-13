import {
    useAppStore,
    useFullScreenPlayerStore,
    usePlaybackSettings,
    useShowVisualizerInSidebar,
    useSideQueueType,
} from '/@/renderer/store';
import { useIsDesktopPresented } from '/@/renderer/store/window-presentation.store';

export function useIsLocalVisualizerSurfaceVisible(): boolean {
    const { webAudio: webAudioEnabled } = usePlaybackSettings();
    const showVisualizerInSidebar = useShowVisualizerInSidebar();
    const rightExpanded = useAppStore((state) => state.sidebar.rightExpanded);
    const sideQueueType = useSideQueueType();
    const { activeTab, expanded, visualizerExpanded } = useFullScreenPlayerStore();
    // Every visualizer lives in the desktop layout, which is hidden behind the mini player
    // and while the window is minimized or in the tray. Keeping capture alive there only
    // fed visualizers nobody could see.
    const desktopPresented = useIsDesktopPresented();

    // The sidebar panel is mounted only while the right sidebar queue is open.
    const sidebarVisualizer =
        showVisualizerInSidebar &&
        webAudioEnabled &&
        rightExpanded &&
        sideQueueType === 'sideQueue';
    const fullScreenPlayerVisualizerTab = expanded && activeTab === 'visualizer' && webAudioEnabled;
    const fullScreenVisualizerOverlay = visualizerExpanded && webAudioEnabled;

    return (
        desktopPresented &&
        (sidebarVisualizer || fullScreenPlayerVisualizerTab || fullScreenVisualizerOverlay)
    );
}
