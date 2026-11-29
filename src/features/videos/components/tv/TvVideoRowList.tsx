import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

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
  /** Gives the first row's first video the focus when the screen opens. */
  focusesFirstRow?: boolean;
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
  focusesFirstRow = true,
}: TvVideoRowListProps) {
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={({ item, index }) => (
        <TvVideoRow
          title={item.title}
          videos={item.videos}
          now={now}
          onPlay={onPlay}
          hasInitialFocus={focusesFirstRow && index === 0}
        />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={emptyContent}
      ItemSeparatorComponent={RowGap}
      initialNumToRender={3}
      maxToRenderPerBatch={2}
      windowSize={3}
      contentContainerStyle={styles.content}
    />
  );
}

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
