import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { tvSpacing } from '@/theme/tvTheme';

import { TvFocusGuide } from './TvFocusGuide';

const COLUMN_GAP = tvSpacing.medium;
const ROW_GAP = tvSpacing.large;
/**
 * Space above the first row, and above whichever row the focus scrolls to the top: the rows
 * snap to the same place the first one rests, so the gap under what sits above never changes.
 */
const TOP_GAP = tvSpacing.screenVertical;

type TvGridLayoutProps<Item> = {
  /** Renders one item at the given width, which fills its column. */
  renderItem: (item: Item, index: number, itemWidth: number) => ReactElement;
  columns: number;
  /** Space beside the grid, enough for a focused item's zoom. */
  horizontalPadding: number;
  ListHeaderComponent?: ReactElement;
};

type TvGridProps<Item> = TvGridLayoutProps<Item> & {
  items: readonly Item[];
  ListEmptyComponent?: ReactElement;
  ListFooterComponent?: ReactElement | null;
  /** Called well before the last row comes into view, so the next page is there in time. */
  onEndReached?: () => void;
};

export type TvGridSection<Item> = {
  /** Above the section's items, or on its own while there are none, e.g. a title and why. */
  heading: ReactElement;
  items: readonly Item[];
};

type TvSectionedGridProps<Item> = TvGridLayoutProps<Item> & {
  /** Must be memoized: new sections build every row again. */
  sections: readonly TvGridSection<Item>[];
};

type GridRow<Item> = {
  heading?: ReactElement;
  items: readonly Item[];
  /** The place of the row's first item among all items of the grid. */
  firstItemIndex: number;
};

/** How many screens ahead of the end the next page starts loading. */
const END_REACHED_SCREENS = 2;

/**
 * A grid for the remote, the one every TV grid of videos or playlists is built on. Its columns
 * share the measured width, so it fills the space on any screen size.
 *
 * Rows and the items in them are keyed by their position, never by the items themselves. With
 * keys from the items, a last row that the next page fills up, or a new video added at the top
 * while the grid is open, makes React remount the cells: the focused one is gone, and Android
 * hands the focus to the first control on the screen (the side menu). Here the cells stay
 * mounted and the focus stays in its place.
 *
 * Off-screen rows stay attached, so one press always reaches the next row, and the focused row
 * snaps to the top natively, in one smooth move per press.
 */
export function TvGrid<Item>({ items, ...listProps }: TvGridProps<Item>) {
  const { columns } = listProps;
  const rows = useMemo(() => splitIntoRows(items, columns), [columns, items]);

  return <TvGridRowList {...listProps} rows={rows} />;
}

/**
 * A grid whose items come in sections, each starting on a new row under its heading. The list
 * header stays in view while the first row has the focus, if both fit on the screen.
 */
export function TvSectionedGrid<Item>({ sections, ...listProps }: TvSectionedGridProps<Item>) {
  const { columns } = listProps;
  const rows = useMemo(() => splitSectionsIntoRows(sections, columns), [columns, sections]);

  return <TvGridRowList {...listProps} rows={rows} keepsHeaderInView />;
}

type TvGridRowListProps<Item> = Omit<TvGridProps<Item>, 'items'> & {
  rows: readonly GridRow<Item>[];
  keepsHeaderInView?: boolean;
};

function TvGridRowList<Item>({
  rows,
  renderItem,
  columns,
  horizontalPadding,
  keepsHeaderInView = false,
  ListHeaderComponent,
  ListEmptyComponent,
  ListFooterComponent,
  onEndReached,
}: TvGridRowListProps<Item>) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const hasItems = rows.some((row) => row.items.length > 0);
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
      {size === undefined ? null : !hasItems ? (
        // Shown on its own: an empty list on Android TV takes the focus itself, where it can't
        // be seen, instead of letting it go to the controls above.
        <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
          {ListHeaderComponent}
          {ListEmptyComponent}
          {rows.map((row, rowIndex) => (
            <View key={`row-${rowIndex}`}>{row.heading}</View>
          ))}
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(_, rowIndex) => `row-${rowIndex}`}
          renderItem={({ item: row, index: rowIndex }) => (
            <View
              scrollSnapAlign={keepsHeaderInView && rowIndex === 0 ? 'end' : 'start'}
              style={styles.rowWithHeading}
            >
              {row.heading}
              {/* Right at the end of a short row stays put, rather than going to another row. */}
              <TvFocusGuide trapFocusRight={row.items.length < columns} style={styles.row}>
                {row.items.map((item, columnIndex) => (
                  <View key={`column-${columnIndex}`} style={{ width: itemWidth }}>
                    {renderItem(item, row.firstItemIndex + columnIndex, itemWidth)}
                  </View>
                ))}
              </TvFocusGuide>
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

function splitIntoRows<Item>(
  items: readonly Item[],
  columns: number,
  firstItemIndex = 0,
): GridRow<Item>[] {
  const rows: GridRow<Item>[] = [];

  for (let start = 0; start < items.length; start += columns) {
    rows.push({
      items: items.slice(start, start + columns),
      firstItemIndex: firstItemIndex + start,
    });
  }

  return rows;
}

/** The rows of every section, the first of each with its heading; an empty one is only that. */
function splitSectionsIntoRows<Item>(
  sections: readonly TvGridSection<Item>[],
  columns: number,
): GridRow<Item>[] {
  let firstItemIndex = 0;

  return sections.flatMap(({ heading, items }) => {
    const [firstRow, ...otherRows] = splitIntoRows(items, columns, firstItemIndex);
    const headedRow = { ...(firstRow ?? { items: [], firstItemIndex }), heading };
    firstItemIndex += items.length;
    return [headedRow, ...otherRows];
  });
}

const styles = StyleSheet.create({
  area: {
    flex: 1,
  },
  rowWithHeading: {
    gap: tvSpacing.medium,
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
