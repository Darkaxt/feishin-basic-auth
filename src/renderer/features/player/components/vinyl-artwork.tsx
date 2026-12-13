import clsx from 'clsx';
import { HTMLMotionProps, motion, useReducedMotion } from 'motion/react';
import { CSSProperties, ReactNode, SyntheticEvent, useState } from 'react';

import styles from './vinyl-artwork.module.css';

import {
    useIsDesktopPresented,
    useIsWindowPresented,
} from '/@/renderer/store/window-presentation.store';
import {
    getVinylPresentation,
    isExactVinylArtworkReady,
    isWideVinylArtwork,
    VINYL_GROOVE_COUNT,
    VINYL_GROOVE_END_RADIUS,
    VINYL_GROOVE_START_RADIUS,
    VINYL_LABEL_RADIUS,
    VINYL_ROTATION_DURATION_MS,
    VINYL_SPINDLE_RADIUS,
} from '/@/shared/utils/vinyl-artwork';

const MotionImage = motion.img;

const grooves = Array.from({ length: VINYL_GROOVE_COUNT }, (_, index) => {
    const progress = index / (VINYL_GROOVE_COUNT - 1);
    return (
        VINYL_GROOVE_START_RADIUS + (VINYL_GROOVE_END_RADIUS - VINYL_GROOVE_START_RADIUS) * progress
    );
});

type VinylArtworkProps = {
    // Blur the artwork for explicit tracks while the record shows (ancestor filters are dropped).
    censored?: boolean;
    className?: string;
    enabled: boolean;
    expectedSrc?: string;
    imageStyle?: CSSProperties;
    isActiveSong: boolean;
    isPlaying: boolean;
    keepRecordOnPause?: boolean;
    loading?: 'eager' | 'lazy';
    motionProps: HTMLMotionProps<'div'>;
    onError?: (event: SyntheticEvent<HTMLImageElement>) => void;
    placeholder: ReactNode;
    requestKey: string;
    shrinkOnPause: boolean;
    src?: string;
    // The mini player stays on screen while the desktop layout behind it is hidden.
    surface?: 'desktop' | 'mini';
};

export const VinylArtwork = ({
    censored = false,
    className,
    enabled,
    expectedSrc,
    imageStyle,
    isActiveSong,
    isPlaying,
    keepRecordOnPause = false,
    loading,
    motionProps,
    onError,
    placeholder,
    requestKey,
    shrinkOnPause,
    src,
    surface = 'desktop',
}: VinylArtworkProps) => {
    const reducedMotion = Boolean(useReducedMotion());
    const windowPresented = useIsWindowPresented();
    const desktopPresented = useIsDesktopPresented();
    const presented = surface === 'mini' ? windowPresented : desktopPresented;
    const [loadState, setLoadState] = useState<{
        failedRequestKey: null | string;
        resolvedRequestKey: null | string;
        wide: boolean;
    }>({
        failedRequestKey: null,
        resolvedRequestKey: null,
        wide: false,
    });

    const sourceMatchesRequest = Boolean(src && expectedSrc && src === expectedSrc);
    const artworkReady =
        sourceMatchesRequest &&
        isExactVinylArtworkReady(
            requestKey,
            loadState.resolvedRequestKey,
            loadState.failedRequestKey,
        );
    const failed = loadState.failedRequestKey === requestKey;
    const presentation = getVinylPresentation({
        artworkReady,
        enabled,
        isActiveSong,
        isPlaying,
        reducedMotion,
        shrinkOnPause,
    });

    const handleLoad = (event: SyntheticEvent<HTMLImageElement>) => {
        if (!sourceMatchesRequest) {
            return;
        }

        const image = event.currentTarget;
        setLoadState({
            failedRequestKey: null,
            resolvedRequestKey: requestKey,
            wide: isWideVinylArtwork(image.naturalWidth, image.naturalHeight),
        });
    };

    const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
        if (sourceMatchesRequest || !enabled) {
            setLoadState({
                failedRequestKey: requestKey,
                resolvedRequestKey: null,
                wide: false,
            });
        }
        onError?.(event);
    };

    if (!src || failed) {
        return (
            <motion.div
                {...motionProps}
                className={clsx(className, styles.root, {
                    [styles.reducedMotion]: reducedMotion,
                    [styles.shrunk]: presentation.shrink,
                })}
                style={{ ...motionProps.style, width: '100%' }}
            >
                <div className={styles.surface}>
                    <div className={styles.placeholder}>{placeholder}</div>
                </div>
            </motion.div>
        );
    }

    if (!enabled) {
        return (
            <MotionImage
                {...(motionProps as HTMLMotionProps<'img'>)}
                className={className}
                loading={loading}
                onError={handleError}
                onLoad={handleLoad}
                src={src}
                style={imageStyle}
            />
        );
    }

    if (!presentation.showRecord && !(keepRecordOnPause && artworkReady)) {
        return (
            <motion.div
                {...motionProps}
                className={clsx(className, styles.root, styles.cover, {
                    [styles.reducedMotion]: reducedMotion,
                    [styles.shrunk]: presentation.shrink,
                })}
                style={{ ...motionProps.style, width: '100%' }}
            >
                <div className={styles.surface}>
                    <img
                        alt=""
                        className={styles.coverArtwork}
                        draggable={false}
                        loading={loading}
                        onError={handleError}
                        onLoad={handleLoad}
                        src={src}
                        style={imageStyle}
                    />
                </div>
            </motion.div>
        );
    }

    return (
        <motion.div
            {...motionProps}
            className={clsx(className, styles.root, styles.recordRoot, {
                [styles.reducedMotion]: reducedMotion,
            })}
            style={{ ...motionProps.style, width: '100%' }}
        >
            <div className={styles.surface}>
                <div aria-hidden="true" className={styles.recordShadow} />
                <div
                    className={clsx(styles.record, {
                        [styles.rotating]:
                            presentation.rotate || (keepRecordOnPause && !reducedMotion),
                    })}
                    style={{
                        animationDuration: `${VINYL_ROTATION_DURATION_MS}ms`,
                        animationPlayState: presentation.rotate && presented ? 'running' : 'paused',
                    }}
                >
                    <img
                        alt=""
                        className={clsx(styles.artwork, {
                            [styles.censoredArtwork]: censored,
                            [styles.wideArtwork]: loadState.wide,
                        })}
                        draggable={false}
                        loading={loading}
                        onError={handleError}
                        onLoad={handleLoad}
                        src={src}
                        style={imageStyle}
                    />
                    <svg
                        aria-hidden="true"
                        className={styles.overlay}
                        focusable="false"
                        viewBox="0 0 200 200"
                    >
                        <circle cx="100" cy="100" fill="black" opacity="0.16" r="98.5" />
                        <circle
                            cx="100"
                            cy="100"
                            fill="none"
                            opacity="0.16"
                            r="99"
                            stroke="currentColor"
                            strokeWidth="1.8"
                        />
                        {grooves.map((radius, index) => (
                            <circle
                                cx="100"
                                cy="100"
                                fill="none"
                                key={radius}
                                opacity={index % 7 === 0 ? 0.22 : 0.13}
                                r={radius * 100}
                                stroke="currentColor"
                                strokeWidth={index % 7 === 0 ? 0.9 : 0.65}
                            />
                        ))}
                        <circle
                            cx="100"
                            cy="100"
                            fill="currentColor"
                            fillOpacity="0.22"
                            r={VINYL_LABEL_RADIUS * 100}
                            stroke="currentColor"
                            strokeOpacity="0.32"
                            strokeWidth="0.8"
                        />
                        <circle
                            cx="100"
                            cy="100"
                            fill="currentColor"
                            fillOpacity="0.92"
                            r={VINYL_SPINDLE_RADIUS * 100}
                            stroke="black"
                            strokeOpacity="0.28"
                            strokeWidth="0.4"
                        />
                    </svg>
                </div>
            </div>
        </motion.div>
    );
};
