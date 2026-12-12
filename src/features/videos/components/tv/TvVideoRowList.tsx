import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { tvSpacing } from '@/theme/tvTheme';

import { TvVideoRow } from './TvVideoRow';

export type TvVideoRowData = {
  key: string;
  title: string;
  videos: QueuedVideo[];
};

type TvVideoRowListProps = {
  rows: readonly TvVideoRowData[];
  now: number;
  onPlay: (videoId: string, queue: QueuedVideo[]) => void;
  /** Scrolls with the rows, above them. */
  header?: ReactElement;
  /** Shown instead of the rows when there are none. */
  emptyContent?: ReactElement;
  /** Called with the first row's first card, e.g. to send the focus to it. */
  onFirstCardView?: (view: TvFocusableView | null) => void;
};

/**
 * Rows of videos stacked vertically, virtualized so only the rows near the screen are mounted:
 * a Chromecast has little memory, and every mounted thumbnail costs some.
 */
export function TvVideoRowList({
  rows,
  now,
  onPlay,
  header,
  emptyContent,
  onFirstCardView,
}: TvVideoRowListProps) {
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={({ item, index }) => (
        // Like the YouTube app, the focused row, title included, always sits at the top of the
        // screen and the rows slide under it (native "item" snapping, TV only). The header snaps
        // to the very top, and the first row to the bottom edge, which keeps the list at the top
        // whenever the header and the first row fit on screen together.
        <View {...(index === 0 ? SNAP_ROW_TO_END : SNAP_ROW_TO_START)}>
          <TvVideoRow
            title={item.title}
            videos={item.videos}
            now={now}
            onPlay={onPlay}
            onFirstCardView={index === 0 ? onFirstCardView : undefined}
          />
        </View>
      )}
      ListHeaderComponent={header ? <View {...SNAP_TO_TOP}>{header}</View> : undefined}
      ListEmptyComponent={emptyContent}
      ItemSeparatorComponent={RowGap}
      // Focus reaches the next row in one press even when it is fully off screen (see TvVideoRow).
      snapToAlignment="item"
      snapToItemPadding={tvSpacing.screenVertical}
      removeClippedSubviews={false}
      initialNumToRender={3}
      maxToRenderPerBatch={2}
      windowSize={3}
      contentContainerStyle={styles.content}
    />
  );
}

const SNAP_ROW_TO_START = { scrollSnapAlign: 'start' } as const;
const SNAP_ROW_TO_END = { scrollSnapAlign: 'end' } as const;
/** Lands the snap target's top far below the screen top, which the list clamps to scroll 0. */
const SNAP_TO_TOP = { scrollSnapOffset: 100_000 } as const;

function RowGap() {
  return <View style={styles.rowGap} />;
}

const styles = StyleSheet.create({
  content: {
    paddingVertical: tvSpacing.screenVertical,
  },
  rowGap: {
    height: tvSpacing.large,
  },
});
