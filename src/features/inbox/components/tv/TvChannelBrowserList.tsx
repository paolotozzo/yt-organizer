import { useCallback, useMemo, useRef, useState, type Ref } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvFocusGuide, type TvFocusableView } from '@/components/tv/TvFocusGuide';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvActiveSearchCard, type TvActiveSearch } from './TvActiveSearchCard';
import { TV_CHANNEL_ROW_HEIGHT, TvChannelListRow, TvLatestUploadsRow } from './TvChannelListRow';
import { TvSortPicker } from './TvSortPicker';
import { useTranslation } from 'react-i18next';

/** The column's width, which the channel browser slides by to show or hide it. */
export const TV_CHANNEL_LIST_WIDTH = 280;
const ROW_GAP = 2;
const ROW_STEP = TV_CHANNEL_ROW_HEIGHT + ROW_GAP;

export type TvLatestUploadsRowData = {
  label: string;
  newThisWeekCount: number;
};

type ChannelListItem =
  | { kind: 'latestUploads'; key: string }
  | { kind: 'channel'; key: string; channel: SubscribedChannel };

type TvChannelBrowserListProps = {
  /** Changes whenever the list shows other channels (a topic or a search): the list restarts. */
  listKey: string;
  /** Null while every channel is listed. */
  activeSearch: TvActiveSearch | null;
  onClearSearch: () => void;
  /** A problem worth a line above the list, such as a failed sort. */
  notice?: string | null;
  /** Opens the Search dialog, to pick topics and keywords. */
  onSearch: () => void;
  /** The first row, when the list has one (not while searching by name). */
  latestUploadsRow: TvLatestUploadsRowData | null;
  channels: readonly SubscribedChannel[];
  /** Whose videos the preview shows; null for New in topics. */
  selectedChannelId: string | null;
  onFocusRow: (channelId: string | null) => void;
  onPressRow: (channelId: string | null) => void;
  emptyMessage: string;
  /** The focus came into the column (see ChannelBrowserScreen.tv.tsx, which then slides it in). */
  onFocusEnter: () => void;
  onFocusLeave: () => void;
  /** The focus came onto Search, the sort order or the active search, or left them. */
  onControlsFocusChange: (areControlsFocused: boolean) => void;
  areaRef: Ref<TvFocusableView>;
};

/**
 * The channel browser's channels, one focus area: Search and the list's sort order side by side,
 * then a dense list whose first row, New in topics, merges the listed channels' new uploads. Up
 * and down move through it and stop at its ends; left goes to the menu, right to the videos.
 *
 * Focus entering it, from the menu or back from the videos or channel beside it, lands on
 * the selected row: the one whose videos show, which is the row last focused, or the first row
 * once the list restarts for another search. Search and the sort order are only reached by moving
 * up from the top: on the one last used, Search the first time. While a search narrows the list,
 * a card between them and the list says so, and clears it.
 */
export function TvChannelBrowserList({
  listKey,
  activeSearch,
  onClearSearch,
  notice,
  onSearch,
  latestUploadsRow,
  channels,
  selectedChannelId,
  onFocusRow,
  onPressRow,
  emptyMessage,
  onFocusEnter,
  onFocusLeave,
  onControlsFocusChange,
  areaRef,
}: TvChannelBrowserListProps) {
  const { t } = useTranslation();
  const [listHeight, setListHeight] = useState<number>();
  const [selectedRowView, setSelectedRowView] = useState<TvFocusableView | null>(null);
  const destinations = useMemo(() => (selectedRowView ? [selectedRowView] : []), [selectedRowView]);
  const items: ChannelListItem[] = [
    ...(latestUploadsRow ? [{ kind: 'latestUploads', key: 'latestUploads' } as const] : []),
    ...channels.map((channel) => ({
      kind: 'channel' as const,
      key: channel.channelId,
      channel,
    })),
  ];

  const focusLatestUploads = useCallback(() => onFocusRow(null), [onFocusRow]);
  const pressLatestUploads = useCallback(() => onPressRow(null), [onPressRow]);

  const searchButtonRef = useRef<TvFocusableView>(null);
  /** The card goes away with the search, so the focus moves on first, rather than get lost. */
  const clearSearch = () => {
    searchButtonRef.current?.requestTVFocus?.();
    onClearSearch();
  };

  return (
    // The whole column is the focus area, its controls included, so it spans the screen's height: left
    // from anywhere in the videos lands here, as Android picks the area in line first.
    <TvFocusGuide
      ref={areaRef}
      destinations={destinations}
      autoFocus
      trapFocusUp
      trapFocusDown
      onFocusEnter={onFocusEnter}
      onFocusLeave={onFocusLeave}
      style={styles.panel}
    >
      <TvFocusGuide
        onFocusEnter={() => onControlsFocusChange(true)}
        onFocusLeave={() => onControlsFocusChange(false)}
        style={styles.controls}
      >
        {/* Not a TvFocusRow, which stops right at its end: here right goes on to the videos. */}
        <TvFocusGuide autoFocus style={styles.controlRow}>
          <TvButton
            viewRef={searchButtonRef}
            label={t('common.search')}
            iconName="magnify"
            onPress={onSearch}
            style={[styles.control, styles.searchButton]}
          />
          <TvSortPicker style={styles.control} />
        </TvFocusGuide>
        {activeSearch ? <TvActiveSearchCard search={activeSearch} onClear={clearSearch} /> : null}
      </TvFocusGuide>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {/*
        The list gets a measured height: inside a focus guide, flex can't size a FlatList, which
        then grew past the screen's bottom edge and let the remote focus rows it thought visible.
      */}
      <View
        style={styles.listArea}
        onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
      >
        {listHeight === undefined ? null : (
          <FlatList
            key={listKey}
            data={items}
            keyExtractor={(item) => item.key}
            renderItem={({ item }) => (
              // The focused row moves to the middle natively, in one smooth move per press: each
              // row is a snap target and the list snaps to the focused one ("item", TV only).
              <View scrollSnapAlign="center">
                {item.kind === 'latestUploads' && latestUploadsRow ? (
                  <TvLatestUploadsRow
                    label={latestUploadsRow.label}
                    newThisWeekCount={latestUploadsRow.newThisWeekCount}
                    isSelected={selectedChannelId === null}
                    onFocus={focusLatestUploads}
                    onPress={pressLatestUploads}
                    viewRef={selectedChannelId === null ? setSelectedRowView : undefined}
                  />
                ) : item.kind === 'channel' ? (
                  <TvChannelListRow
                    channel={item.channel}
                    isSelected={selectedChannelId === item.channel.channelId}
                    onFocusChannel={onFocusRow}
                    onPressChannel={onPressRow}
                    viewRef={
                      selectedChannelId === item.channel.channelId ? setSelectedRowView : undefined
                    }
                  />
                ) : null}
              </View>
            )}
            getItemLayout={(_, index) => ({ length: ROW_STEP, offset: ROW_STEP * index, index })}
            ItemSeparatorComponent={RowGap}
            snapToAlignment="item"
            // Off-screen rows stay attached, so one press always reaches the next row.
            removeClippedSubviews={false}
            initialNumToRender={14}
            maxToRenderPerBatch={8}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            style={{ height: listHeight }}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={<Text style={styles.emptyMessage}>{emptyMessage}</Text>}
          />
        )}
      </View>
    </TvFocusGuide>
  );
}

function RowGap() {
  return <View style={styles.rowGap} />;
}

const styles = StyleSheet.create({
  panel: {
    width: TV_CHANNEL_LIST_WIDTH,
    paddingTop: tvSpacing.screenVertical,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.surfaceBorder,
    backgroundColor: colors.background,
  },
  controls: {
    gap: tvSpacing.small + 2,
    paddingHorizontal: tvSpacing.small + 2,
    paddingBottom: tvSpacing.small + 4,
  },
  controlRow: {
    flexDirection: 'row',
    gap: tvSpacing.small - 2,
  },
  /** Narrower than other buttons, so the longest sort order fits beside Search. */
  control: {
    paddingHorizontal: 12,
  },
  /** Takes the width the sort order leaves. */
  searchButton: {
    flex: 1,
  },
  notice: {
    paddingHorizontal: tvSpacing.medium + 2,
    paddingBottom: tvSpacing.small,
    color: colors.warning,
    fontSize: tvFontSizes.caption,
  },
  listArea: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: tvSpacing.small - 2,
    paddingBottom: tvSpacing.screenVertical,
  },
  rowGap: {
    height: ROW_GAP,
  },
  emptyMessage: {
    paddingHorizontal: tvSpacing.small,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
