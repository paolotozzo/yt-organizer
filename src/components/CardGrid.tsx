import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme/colors';

/** Cards are about this wide unless the grid is told otherwise. */
const DEFAULT_TARGET_CARD_WIDTH = 280;
const MIN_COLUMNS = 2;
/** Each card's own padding, which its hover background fills. */
export const CARD_GRID_CARD_PADDING = spacing.small;
const CARD_GAP = spacing.small;

type CardGridProps<Item> = {
  items: readonly Item[];
  keyExtractor: (item: Item) => string;
  /** Draws one item as a card of the given width, with CARD_GRID_CARD_PADDING around it. */
  renderCard: (item: Item, cardWidth: number) => ReactNode;
  /** The grid fits as many columns of about this width as it has room for. */
  targetCardWidth?: number;
  /** Shows only the first rows, e.g. one row as a preview of a longer list. */
  maxRows?: number;
};

/**
 * Cards side by side in rows that wrap, as many per row as the width allows: how the web
 * app's desktop layout shows what phones show as a list. It is as tall as its cards, so the
 * screen it is on scrolls it.
 */
export function CardGrid<Item>({
  items,
  keyExtractor,
  renderCard,
  targetCardWidth = DEFAULT_TARGET_CARD_WIDTH,
  maxRows,
}: CardGridProps<Item>) {
  const [width, setWidth] = useState(0);
  const columns = Math.max(
    MIN_COLUMNS,
    Math.floor((width + CARD_GAP) / (targetCardWidth + CARD_GAP)),
  );
  const cardWidth = Math.floor((width - CARD_GAP * (columns - 1)) / columns);
  const shownItems = maxRows === undefined ? items : items.slice(0, columns * maxRows);

  return (
    <View style={styles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {/* Nothing until the width is known: cards of a guessed width would jump. */}
      {width > 0
        ? shownItems.map((item) => (
            <View key={keyExtractor(item)} style={{ width: cardWidth }}>
              {renderCard(item, cardWidth)}
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: CARD_GAP,
    rowGap: spacing.medium,
    // The hover background reaches into the page's margin, so thumbnails line up with the title.
    marginHorizontal: -CARD_GRID_CARD_PADDING,
  },
});
