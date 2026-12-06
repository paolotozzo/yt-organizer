import { useCallback, useMemo, type Ref } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { TvFocusGuide, type TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvFocusRow } from '@/components/tv/TvFocusRow';
import { TvGrid } from '@/components/tv/TvGrid';
import { TvSortPicker } from '@/features/inbox/components/tv/TvSortPicker';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { TvHideShortsChip } from '@/features/shorts/components/tv/TvHideShortsChip';
import { TV_VIDEO_GRID_COLUMNS } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { TvVideoCard } from '@/features/videos/components/tv/TvVideoCard';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

const LOGO_CIRCLE_SIZE = 56;

type TvLatestUploadsPanelProps = {
  /** Changes with the channels whose uploads are merged: the grid restarts at its top. */
  gridKey: string;
  title: string;
  subtitle: string;
  /** Null while there are no videos to show yet. */
  videos: QueuedVideo[] | null;
  /** Shown in place of the grid while `videos` is null or empty. */
  statusMessage: string;
  now: number;
  onPlay: (videoId: string, queue: QueuedVideo[]) => void;
  /** Called with the first video's view, which the panel's focus enters on. */
  onFirstVideoView: (view: TvFocusableView | null) => void;
  firstVideoView: TvFocusableView | null;
  /** Insets the content as the channel view does, so the two line up in the same place. */
  horizontalPadding: number;
  areaRef: Ref<TvFocusableView>;
};

/**
 * The listed channels' new uploads merged into one feed, laid out like a channel's page (see
 * TvChannelView): who it gathers, a row with Hide Shorts and the channels' sort order, then the
 * videos. One focus area: entering it lands on the first video (or on the row of controls while
 * there are none); up from the first row of videos reaches the controls.
 */
export function TvLatestUploadsPanel({
  gridKey,
  title,
  subtitle,
  videos,
  statusMessage,
  now,
  onPlay,
  onFirstVideoView,
  firstVideoView,
  horizontalPadding,
  areaRef,
}: TvLatestUploadsPanelProps) {
  const destinations = useMemo(() => (firstVideoView ? [firstVideoView] : []), [firstVideoView]);
  const playFromGrid = useCallback(
    (videoId: string) => onPlay(videoId, videos ?? []),
    [onPlay, videos],
  );
  const padding = { paddingHorizontal: horizontalPadding };

  return (
    <TvFocusGuide ref={areaRef} destinations={destinations} autoFocus style={styles.panel}>
      <View style={[styles.header, padding]}>
        <View style={styles.identity}>
          <View style={styles.logoCircle}>
            <Image source={VIDBENTO_LOGO} style={styles.logo} />
          </View>
          <View style={styles.identityTexts}>
            <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>
        <TvFocusRow style={styles.controls}>
          <TvHideShortsChip />
          <TvSortPicker />
        </TvFocusRow>
      </View>
      {/*
        The grid is one block, like a row (see TvFocusRow): down from the controls lands on the
        video last focused, or the first one, never on whichever card sits nearest.
      */}
      <TvFocusGuide autoFocus style={styles.gridArea}>
        {videos === null || videos.length === 0 ? (
          <Text style={[styles.statusMessage, padding]}>{statusMessage}</Text>
        ) : (
          <TvGrid
            key={gridKey}
            items={videos}
            keyExtractor={(video) => video.videoId}
            columns={TV_VIDEO_GRID_COLUMNS}
            horizontalPadding={horizontalPadding}
            renderItem={(video, index, itemWidth) => (
              <TvVideoCard
                video={video}
                now={now}
                onPress={playFromGrid}
                width={itemWidth}
                viewRef={index === 0 ? onFirstVideoView : undefined}
              />
            )}
          />
        )}
      </TvFocusGuide>
    </TvFocusGuide>
  );
}

const VIDBENTO_LOGO = require('../../../../../assets/vidbento-logo.png');

/** Sizes match TvChannelView's header, so switching rows doesn't move the content around. */
const styles = StyleSheet.create({
  panel: {
    flex: 1,
  },
  header: {
    gap: tvSpacing.medium,
    paddingTop: tvSpacing.screenVertical,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
  },
  identityTexts: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  logoCircle: {
    width: LOGO_CIRCLE_SIZE,
    height: LOGO_CIRCLE_SIZE,
    borderRadius: LOGO_CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  logo: {
    width: 32,
    height: 32,
  },
  controls: {
    flexDirection: 'row',
    gap: tvSpacing.small,
  },
  gridArea: {
    flex: 1,
  },
  statusMessage: {
    paddingTop: tvSpacing.screenVertical,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
