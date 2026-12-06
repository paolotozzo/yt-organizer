import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { tvSpacing } from '@/theme/tvTheme';

const COLUMN_GAP = tvSpacing.medium;
const ROW_GAP = tvSpacing.large;
/**
 * Space above the first row, and above whichever row the focus scrolls to the top: the rows
 * snap to the same place the first one rests, so the gap under what sits above never changes.
 */
const TOP_GAP = tvSpacing.screenVertical;

type TvGridProps<Item> = {
  items: readonly Item[];
  keyExtractor: (item: Item) => string;
  /** Renders one item at the given width, which fills its column. */
  renderItem: (item: Item, index: number, itemWidth: number) => ReactElement;
  columns: number;
  /** Space beside the grid, enough for a focused item's zoom. */
  horizontalPadding: number;
  ListHeaderComponent?: ReactElement;
  ListEmptyComponent?: ReactElement;
  ListFooterComponent?: ReactElement | null;
  /** Called well before the last row comes into view, so the next page is there in time. */
  onEndReached?: () => void;
};

/** How many screens ahead of the end the next page starts loading. */
const END_REACHED_SCREENS = 2;

/**
 * A grid for the remote, the one every TV grid of videos or playlists is built on. Its columns
 * share the measured width, so it fills the space on any screen size.
 *
 * Rows are keyed by their position, never by the items in them. A FlatList with `numColumns`
 * keys each row by its items' keys, so a last row that the next page fills up became a new row:
 * React remounted it, the focused item in it was gone, and Android handed the focus to the
 * first control on the screen (the side menu). Here a growing row keeps its items mounted.
 *
 * Off-screen rows stay attached, so one press always reaches the next row, and the focused row
 * snaps to the top natively, in one smooth move per press.
 */
export function TvGrid<Item>({
  items,
  keyExtractor,
  renderItem,
  columns,
  horizontalPadding,
  ListHeaderComponent,
  ListEmptyComponent,
  ListFooterComponent,
  onEndReached,
}: TvGridProps<Item>) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const rows = useMemo(() => splitIntoRows(items, columns), [columns, items]);
  const itemWidth = size
    ? Math.floor((size.width - 2 * horizontalPadding - (columns - 1) * COLUMN_GAP) / columns)
    : 0;

  return (
    // Measured, because inside a focus guide flex can't size a FlatList, and the columns need it.
    <View
      style={styles.area}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((current) =>
          current?.width === width && current.height === height ? current : { width, height },
        );
      }}
    >
      {size === undefined ? null : items.length === 0 && ListEmptyComponent ? (
        // Shown on its own: an empty list on Android TV takes the focus itself, where it can't
        // be seen, instead of letting it go to the controls above.
        <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
          {ListHeaderComponent}
          {ListEmptyComponent}
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(_, rowIndex) => `row-${rowIndex}`}
          renderItem={({ item: rowItems, index: rowIndex }) => (
            <View scrollSnapAlign="start" style={styles.row}>
              {rowItems.map((item, columnIndex) => (
                <View key={keyExtractor(item)} style={{ width: itemWidth }}>
                  {renderItem(item, rowIndex * columns + columnIndex, itemWidth)}
                </View>
              ))}
            </View>
          )}
          snapToAlignment="item"
          snapToItemPadding={TOP_GAP}
          removeClippedSubviews={false}
          initialNumToRender={3}
          maxToRenderPerBatch={2}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={ListHeaderComponent}
          ListFooterComponent={ListFooterComponent ?? undefined}
          onEndReached={onEndReached}
          onEndReachedThreshold={END_REACHED_SCREENS}
          style={{ height: size.height }}
          contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding }]}
        />
      )}
    </View>
  );
}

function splitIntoRows<Item>(items: readonly Item[], columns: number): Item[][] {
  const rows: Item[][] = [];

  for (let start = 0; start < items.length; start += columns) {
    rows.push(items.slice(start, start + columns));
  }

  return rows;
}

const styles = StyleSheet.create({
  area: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: COLUMN_GAP,
  },
  content: {
    gap: ROW_GAP,
    paddingVertical: TOP_GAP,
  },
});
