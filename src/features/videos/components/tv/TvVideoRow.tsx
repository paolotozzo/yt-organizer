import { useCallback } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TV_VIDEO_CARD_WIDTH, TvVideoCard } from './TvVideoCard';

const CARD_STEP = TV_VIDEO_CARD_WIDTH + tvSpacing.medium;

type TvVideoRowProps = {
  title: string;
  videos: QueuedVideo[];
  now: number;
  /** Plays a video with the rest of the row as "Up next". */
  onPlay: (videoId: string, queue: QueuedVideo[]) => void;
  /** Gives the row's first video the focus when the screen opens. */
  hasInitialFocus?: boolean;
};

/** A titled, horizontally scrolling row of videos, the building block of the TV screens. */
export function TvVideoRow({ title, videos, now, onPlay, hasInitialFocus = false }: TvVideoRowProps) {
  const playFromRow = useCallback((videoId: string) => onPlay(videoId, videos), [onPlay, videos]);

  return (
    <View style={styles.row}>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <FlatList
        horizontal
        data={videos}
        keyExtractor={(video) => video.videoId}
        renderItem={({ item, index }) => (
          <TvVideoCard
            video={item}
            now={now}
            onPress={playFromRow}
            hasTVPreferredFocus={hasInitialFocus && index === 0}
          />
        )}
        getItemLayout={(_, index) => ({ length: CARD_STEP, offset: CARD_STEP * index, index })}
        ItemSeparatorComponent={CardGap}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        initialNumToRender={5}
        windowSize={3}
      />
    </View>
  );
}

function CardGap() {
  return <View style={styles.cardGap} />;
}

const styles = StyleSheet.create({
  row: {
    gap: tvSpacing.small,
  },
  title: {
    paddingHorizontal: tvSpacing.large,
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
  content: {
    // Room for the focused card's zoom, so it isn't clipped by the row.
    paddingHorizontal: tvSpacing.large,
    paddingVertical: tvSpacing.small,
  },
  cardGap: {
    width: tvSpacing.medium,
  },
});
