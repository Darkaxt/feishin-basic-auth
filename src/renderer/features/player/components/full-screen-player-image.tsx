import clsx from 'clsx';
import { AnimatePresence, HTMLMotionProps, Variants } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './full-screen-player-image.module.css';

import { useItemImageUrl } from '/@/renderer/components/item-image/item-image';
import { SharedFullscreenPlayerMetadata } from '/@/renderer/features/player/components/shared-full-screen-player-metadata';
import { VinylArtwork } from '/@/renderer/features/player/components/vinyl-artwork';
import {
    useIsRadioActive,
    useRadioPlayer,
} from '/@/renderer/features/radio/hooks/use-radio-player';
import {
    PlayerItem,
    useFullScreenPlayerStore,
    useGeneralSettings,
    useNativeAspectRatio,
    usePlayerData,
    usePlayerSong,
    usePlayerStatus,
} from '/@/renderer/store';
import { formatPartialIsoDateUTC } from '/@/renderer/utils';
import { Badge } from '/@/shared/components/badge/badge';
import { Center } from '/@/shared/components/center/center';
import { Flex } from '/@/shared/components/flex/flex';
import { Icon } from '/@/shared/components/icon/icon';
import { useSetState } from '/@/shared/hooks/use-set-state';
import { ExplicitStatus, LibraryItem } from '/@/shared/types/domain-types';
import { PlayerStatus } from '/@/shared/types/types';
import { getFullscreenArtworkSlots } from '/@/shared/utils/fullscreen-player-image';

const imageVariants: Variants = {
    closed: {
        opacity: 0,
        transition: {
            duration: 0.8,
            ease: 'linear',
        },
    },
    initial: {
        opacity: 0,
    },
    open: (custom) => {
        const { isOpen } = custom;
        return {
            opacity: isOpen ? 1 : 0,
            transition: {
                duration: 0.4,
                ease: 'linear',
            },
        };
    },
};

const ImageWithPlaceholder = ({
    className,
    expectedSrc,
    explicit,
    isActiveSong,
    isPlaying,
    placeholderIcon = 'itemAlbum',
    requestKey,
    shrinkOnPause,
    src,
    vinylEnabled,
    ...motionProps
}: HTMLMotionProps<'div'> & {
    expectedSrc?: string;
    explicit?: boolean;
    isActiveSong: boolean;
    isPlaying: boolean;
    placeholder?: string;
    placeholderIcon?: 'itemAlbum' | 'radio';
    requestKey: string;
    shrinkOnPause: boolean;
    src?: string;
    vinylEnabled: boolean;
}) => {
    const nativeAspectRatio = useNativeAspectRatio();
    const useImageAspectRatio = useFullScreenPlayerStore((state) => state.useImageAspectRatio);
    const placeholder = (
        <Center
            style={{
                background: 'var(--theme-colors-surface)',
                borderRadius: 'var(--theme-card-default-radius)',
                height: '100%',
                width: '100%',
            }}
        >
            <Icon color="muted" icon={placeholderIcon} size="25%" />
        </Center>
    );

    return (
        <VinylArtwork
            censored={explicit}
            className={clsx(styles.image, className, {
                [styles.censored]: explicit,
            })}
            enabled={vinylEnabled}
            expectedSrc={expectedSrc}
            imageStyle={{
                objectFit: nativeAspectRatio || useImageAspectRatio ? 'contain' : 'cover',
                width: nativeAspectRatio || useImageAspectRatio ? 'auto' : '100%',
            }}
            isActiveSong={isActiveSong}
            isPlaying={isPlaying}
            motionProps={motionProps}
            placeholder={placeholder}
            requestKey={requestKey}
            shrinkOnPause={shrinkOnPause}
            src={src}
        />
    );
};

export const FullScreenPlayerImage = () => {
    const { t } = useTranslation();
    const mainImageRef = useRef<HTMLImageElement | null>(null);
    const [imageContainerWidth, setImageContainerWidth] = useState<null | number>(null);

    const isRadioActive = useIsRadioActive();
    const { currentStationArt: currentRadioStationArt } = useRadioPlayer();

    const currentSong = usePlayerSong();
    const playerStatus = usePlayerStatus();
    const { nextSong } = usePlayerData();
    const { blurExplicitImages, playerItems } = useGeneralSettings();
    const {
        coverArtSize,
        shrinkVinylArtworkOnPause,
        titleDisplayType,
        titleLineCount,
        vinylArtworkEnabled,
    } = useFullScreenPlayerStore();

    const currentImageUrl = useItemImageUrl({
        id: currentSong?.imageId || undefined,
        itemType: LibraryItem.SONG,
        serverId: currentSong?._serverId,
        type: 'fullScreenPlayer',
    });

    const nextImageUrl = useItemImageUrl({
        id: nextSong?.imageId || undefined,
        itemType: LibraryItem.SONG,
        serverId: nextSong?._serverId,
        type: 'fullScreenPlayer',
    });

    const currentArtworkRequestKey = [
        currentSong?._uniqueId,
        currentSong?.imageId,
        currentImageUrl,
        currentSong?._serverId,
        coverArtSize,
    ].join('|');
    const nextArtworkRequestKey = [
        nextSong?._uniqueId,
        nextSong?.imageId,
        nextImageUrl,
        nextSong?._serverId,
        coverArtSize,
    ].join('|');
    const radioImage = useItemImageUrl({
        id: currentRadioStationArt?.imageId || undefined,
        itemType: LibraryItem.RADIO_STATION,
        serverId: currentRadioStationArt?.serverId,
        type: 'fullScreenPlayer',
    });
    const radioArtworkRequestKey = [
        currentRadioStationArt?.imageId,
        radioImage,
        currentRadioStationArt?.serverId,
    ].join('|');

    const [imageState, setImageState] = useSetState({
        bottomExplicit: nextSong?.explicitStatus === ExplicitStatus.EXPLICIT,
        bottomImage: nextImageUrl,
        bottomRequestKey: nextArtworkRequestKey,
        current: 0,
        topExplicit: currentSong?.explicitStatus === ExplicitStatus.EXPLICIT,
        topImage: currentImageUrl,
        topRequestKey: currentArtworkRequestKey,
    });
    const pendingArtworkRef = useRef<{
        bottom?: { explicit: boolean; image?: string; requestKey: string };
        top?: { explicit: boolean; image?: string; requestKey: string };
    }>({});

    const isItemEnabled = (item: PlayerItem) =>
        !playerItems.find((entry) => entry.id === item)?.disabled;
    const showTitle = isItemEnabled(PlayerItem.TITLE);
    const showArtist = isItemEnabled(PlayerItem.ARTIST);
    const showAlbum = isItemEnabled(PlayerItem.ALBUM);

    // Track previous song to detect changes
    const previousSongRef = useRef<string | undefined>(currentSong?._uniqueId);
    const imageStateRef = useRef(imageState);

    const builtDataItems = {
        bit_depth: currentSong?.bitDepth && <Badge>{currentSong?.bitDepth} bit</Badge>,
        bit_rate: currentSong?.bitRate && <Badge>{currentSong?.bitRate} kbps</Badge>,
        bpm: currentSong?.bpm && (
            <Badge>
                {currentSong?.bpm} {t('common.bpm')}
            </Badge>
        ),
        codec: currentSong?.container && <Badge>{currentSong?.container}</Badge>,
        date: currentSong?.date && <Badge>{formatPartialIsoDateUTC(currentSong?.date)}</Badge>,
        disc_number: currentSong?.discNumber && (
            <Badge>
                {t('common.disc')} {currentSong?.discNumber}
            </Badge>
        ),
        genres:
            currentSong?.genres &&
            currentSong?.genres
                .slice(0, 2)
                .map((genre) => <Badge key={genre.id}>{genre.name}</Badge>),
        release_date: currentSong?.releaseDate && (
            <Badge>{formatPartialIsoDateUTC(currentSong?.releaseDate)}</Badge>
        ),
        release_type: currentSong?.tags?.releasetype && (
            <Badge>{currentSong?.tags?.releasetype[0]}</Badge>
        ),
        release_year: currentSong?.releaseYear && <Badge>{currentSong?.releaseYear}</Badge>,
        sample_rate: currentSong?.sampleRate && <Badge>{currentSong?.sampleRate / 1000} kHz</Badge>,
        track_number: currentSong?.trackNumber && (
            <Badge>
                {t('common.trackNumber')} {currentSong?.trackNumber}
            </Badge>
        ),
        year: currentSong?.year && <Badge>{currentSong?.year}</Badge>,
    };

    const showMetadata =
        playerItems.some((i) => !i.disabled && builtDataItems[i.id]) ||
        showTitle ||
        showArtist ||
        showAlbum;

    useLayoutEffect(() => {
        const updateImageContainerWidth = () => {
            if (mainImageRef.current) {
                const width = mainImageRef.current.getBoundingClientRect().width;
                setImageContainerWidth(width);
            }
        };

        updateImageContainerWidth();
        window.addEventListener('resize', updateImageContainerWidth);

        return () => window.removeEventListener('resize', updateImageContainerWidth);
    }, []);

    useLayoutEffect(() => {
        const updateImageContainerWidth = () => {
            if (mainImageRef.current) {
                const width = mainImageRef.current.getBoundingClientRect().width;
                setImageContainerWidth(width);
            }
        };

        updateImageContainerWidth();
    }, [titleDisplayType, titleLineCount, coverArtSize]);

    // Keep ref in sync
    useEffect(() => {
        imageStateRef.current = imageState;
    }, [imageState]);

    // Update images when song or size changes (skip when playing radio - no album art)
    useEffect(() => {
        if (isRadioActive) {
            return;
        }
        if (currentSong?._uniqueId === previousSongRef.current) {
            return;
        }

        const isTop = imageStateRef.current.current === 0;

        if (isTop) {
            pendingArtworkRef.current.top = {
                explicit: nextSong?.explicitStatus === ExplicitStatus.EXPLICIT,
                image: nextImageUrl,
                requestKey: nextArtworkRequestKey,
            };
            setImageState({
                bottomExplicit: currentSong?.explicitStatus === ExplicitStatus.EXPLICIT,
                bottomImage: currentImageUrl,
                bottomRequestKey: currentArtworkRequestKey,
                current: 1,
            });
        } else {
            pendingArtworkRef.current.bottom = {
                explicit: nextSong?.explicitStatus === ExplicitStatus.EXPLICIT,
                image: nextImageUrl,
                requestKey: nextArtworkRequestKey,
            };
            setImageState({
                current: 0,
                topExplicit: currentSong?.explicitStatus === ExplicitStatus.EXPLICIT,
                topImage: currentImageUrl,
                topRequestKey: currentArtworkRequestKey,
            });
        }

        previousSongRef.current = currentSong?._uniqueId;
    }, [
        isRadioActive,
        currentSong?._uniqueId,
        currentImageUrl,
        nextSong?._uniqueId,
        nextImageUrl,
        currentArtworkRequestKey,
        nextArtworkRequestKey,
        setImageState,
        currentSong?.explicitStatus,
        nextSong?.explicitStatus,
    ]);

    const artworkSlots = getFullscreenArtworkSlots(
        imageState.current as 0 | 1,
        imageState.topImage,
        imageState.bottomImage,
    );

    const commitPendingArtwork = (slot: 'bottom' | 'top') => {
        const pending = pendingArtworkRef.current[slot];
        if (!pending) {
            return;
        }

        pendingArtworkRef.current[slot] = undefined;
        if (slot === 'top') {
            setImageState({
                topExplicit: pending.explicit,
                topImage: pending.image,
                topRequestKey: pending.requestKey,
            });
        } else {
            setImageState({
                bottomExplicit: pending.explicit,
                bottomImage: pending.image,
                bottomRequestKey: pending.requestKey,
            });
        }
    };

    return (
        <Flex
            align="center"
            className={clsx(styles.playerContainer, 'full-screen-player-image-container')}
            direction="column"
            h="100%"
            justify="center"
            p="1rem"
            w="100%"
        >
            <div
                className={styles.imageContainer}
                ref={mainImageRef}
                style={{
                    marginBottom: showMetadata ? '2rem' : undefined,
                    maxHeight: `${coverArtSize}%`,
                }}
            >
                <AnimatePresence initial={false} mode="sync">
                    {!isRadioActive &&
                        artworkSlots.map((slot) => {
                            if (!slot.render) {
                                return null;
                            }

                            const explicit =
                                slot.id === 'top'
                                    ? imageState.topExplicit
                                    : imageState.bottomExplicit;
                            const requestKey =
                                slot.id === 'top'
                                    ? imageState.topRequestKey
                                    : imageState.bottomRequestKey;

                            return (
                                <ImageWithPlaceholder
                                    animate="open"
                                    className="full-screen-player-image"
                                    custom={{ isOpen: slot.active }}
                                    draggable={false}
                                    exit="closed"
                                    expectedSrc={slot.src || ''}
                                    explicit={blurExplicitImages && explicit}
                                    initial="closed"
                                    isActiveSong={slot.active}
                                    isPlaying={playerStatus === PlayerStatus.PLAYING}
                                    key={slot.id}
                                    onAnimationComplete={() => {
                                        if (!slot.active) {
                                            commitPendingArtwork(slot.id);
                                        }
                                    }}
                                    placeholder="var(--theme-colors-foreground-muted)"
                                    requestKey={requestKey}
                                    shrinkOnPause={shrinkVinylArtworkOnPause}
                                    src={slot.src || ''}
                                    variants={imageVariants}
                                    vinylEnabled={vinylArtworkEnabled}
                                />
                            );
                        })}

                    {isRadioActive && (
                        <ImageWithPlaceholder
                            animate="open"
                            className="full-screen-player-image"
                            custom={{ isOpen: true }}
                            draggable={false}
                            exit="closed"
                            expectedSrc={radioImage || ''}
                            initial="closed"
                            isActiveSong={false}
                            isPlaying={false}
                            key="radio"
                            placeholder="var(--theme-colors-foreground-muted)"
                            placeholderIcon="radio"
                            requestKey={radioArtworkRequestKey}
                            shrinkOnPause={false}
                            src={radioImage || ''}
                            variants={imageVariants}
                            vinylEnabled={false}
                        />
                    )}
                </AnimatePresence>
            </div>
            <SharedFullscreenPlayerMetadata imageContainerWidth={imageContainerWidth} />
        </Flex>
    );
};
