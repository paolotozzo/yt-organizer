import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { spacing } from '@/theme/colors';

/** Video cards are about this wide in the desktop grids, like YouTube's on a laptop. */
const VIDEO_CARD_TARGET_WIDTH = 340;
const MAX_VIDEO_COLUMNS = 5;

/**
 * Width that something beside a video list takes from the screen, such as the channel list
 * next to a channel's page in the desktop Channels, so the grid fits its cards in what is left.
 */
export const VideoGridReservedWidthContext = createContext(0);

/**
 * Video lists show one full-width card per row on phones, and a grid of cards in the web app's
 * desktop layout. Lists pass `columns` to FlashList's numColumns, wrap each card in
 * VideoGridCell and add `gridContentStyle` to their content.
 */
export function useVideoGrid() {
  const { isDesktop, contentWidth } = useDesktopLayout();
  const reservedWidth = useContext(VideoGridReservedWidthContext);
  const columns = isDesktop
    ? Math.min(
        MAX_VIDEO_COLUMNS,
        Math.max(2, Math.floor((contentWidth - reservedWidth) / VIDEO_CARD_TARGET_WIDTH)),
      )
    : 1;
  const isGrid = columns > 1;

  return {
    columns,
    isGrid,
    gridContentStyle: isGrid ? styles.gridContent : null,
  };
}

/** Spaces a card from its neighbours in a grid; a full-width card needs no wrapper. */
export function VideoGridCell({ isGrid, children }: { isGrid: boolean; children: ReactNode }) {
  return isGrid ? <View style={styles.cell}>{children}</View> : children;
}

const styles = StyleSheet.create({
  gridContent: {
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.medium,
  },
  cell: {
    paddingHorizontal: spacing.small,
  },
});
