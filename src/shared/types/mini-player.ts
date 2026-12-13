export interface MiniPlayerCommand {
    action: 'dismiss' | 'enter' | 'queue' | 'restore';
    queueOpen?: boolean;
}

export interface MiniPlayerState {
    active: boolean;
    queueOpen: boolean;
    viewportWidth?: number;
}

// Native window presentation: false while the main window is minimized or hidden to the tray.
export interface WindowPresentation {
    visible: boolean;
}
