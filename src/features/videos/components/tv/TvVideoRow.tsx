import { useCallback, type ReactNode } from 'react';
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
  /** Buttons shown after the title, such as Play all. */
  actions?: ReactNode;
};

/** A titled, horizontally scrolling row of videos, the building block of the TV screens. */
export function TvVideoRow({ title, videos, now, onPlay, actions }: TvVideoRowProps) {
  const playFromRow = useCallback((videoId: string) => onPlay(videoId, videos), [onPlay, videos]);

  return (
    <View style={styles.row}>
      <View style={styles.titleRow}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {actions}
      </View>
      <FlatList
        horizontal
        data={videos}
        keyExtractor={(video) => video.videoId}
        renderItem={({ item }) => (
          // Like the YouTube app, the focused card always sits at the start of the row, in line
          // with the title, and the row slides under it: each card is a snap target ("start",
          // with the row's padding) for the native list ("item" alignment, TV only).
          <View scrollSnapAlign="start">
            <TvVideoCard video={item} now={now} onPress={playFromRow} />
          </View>
        )}
        getItemLayout={(_, index) => ({ length: CARD_STEP, offset: CARD_STEP * index, index })}
        ItemSeparatorComponent={CardGap}
        showsHorizontalScrollIndicator={false}
        // "item" also makes the native list move focus straight to the next card, even when it is
        // fully off screen. Without it Android's arrowScroll only scrolls on the first press when
        // the next card is beyond the screen edge.
        snapToAlignment="item"
        snapToItemPadding={tvSpacing.large}
        // Keep off-screen cards attached: Android FlatLists detach them by default, and a detached
        // card cannot take focus, so the remote would scroll to it first instead of selecting it.
        removeClippedSubviews={false}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.large,
  },
  title: {
    flexShrink: 1,
    marginRight: tvSpacing.small,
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
