import { useCallback, useState } from 'react';

import type { Tab } from '@/components/TabBar';
import { keepOnlyLongerVideos, keepOnlyShorts } from '@/features/shorts/channelUploadsSplit';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { useFilteredPagedVideos, type PagedVideos } from '@/features/videos/usePagedVideos';

import { useSplitPlaylistTab, type ChannelUploads } from './channelUploads';
import { i18n } from '@/i18n/i18n';

export type ChannelTabKey = 'videos' | 'shorts' | 'playlists';
export type ChannelUploadsTabKey = Exclude<ChannelTabKey, 'playlists'>;

/** A channel page's tabs, in YouTube's order, on the phone and the TV. */
export const CHANNEL_TABS: readonly Tab<ChannelTabKey>[] = (
  ['videos', 'shorts', 'playlists'] as const
).map((key) => ({
  key,
  // Read when shown, so the label is in the app's current language.
  get label() {
    return i18n.t(`channels.tabs.${key}`);
  },
}));

const UPLOADS_TABS: Record<
  ChannelUploadsTabKey,
  { filterVideos: (videos: readonly ChannelVideo[]) => ChannelVideo[] }
> = {
  videos: { filterVideos: keepOnlyLongerVideos },
  shorts: { filterVideos: keepOnlyShorts },
};

/**
 * Both tabs split the same uploads, so a tab whose kind of video is rare loads a few more
 * pages on its own (2 quota units each) rather than showing a nearly empty list.
 */
const UPLOADS_FILL_OPTIONS = { minimumVisibleCount: 8, maxAutoLoadedPages: 2 } as const;

/**
 * The uploads one tab shows: the channel's longer videos, or only its Shorts. They come from
 * the tab's own upload playlist, or from all uploads split on the device (see channelUploads).
 */
export function useChannelUploadsTab(
  uploads: ChannelUploads,
  tabKey: ChannelUploadsTabKey,
  isActive: boolean,
): { videos: PagedVideos<ChannelVideo>; emptyMessage: string } {
  const { filterVideos } = UPLOADS_TABS[tabKey];
  const emptyMessage = i18n.t(`channels.emptyTab.${tabKey}`);
  const playlistVideos = useSplitPlaylistTab(uploads, tabKey);
  const splitVideos = useFilteredPagedVideos(uploads.allUploads, filterVideos, {
    ...UPLOADS_FILL_OPTIONS,
    isActive: isActive && !uploads.usesSplitPlaylists,
  });

  return { videos: uploads.usesSplitPlaylists ? playlistVideos : splitVideos, emptyMessage };
}

const INITIAL_OPENED_TABS: ReadonlySet<ChannelTabKey> = new Set(['videos']);

/**
 * The selected tab, and every tab opened so far: a tab stays mounted once opened, so
 * switching back keeps its data and scroll, while a tab never opened costs no request.
 */
export function useChannelTabSelection() {
  const [selectedTab, setSelectedTab] = useState<ChannelTabKey>('videos');
  const [openedTabs, setOpenedTabs] = useState<ReadonlySet<ChannelTabKey>>(INITIAL_OPENED_TABS);

  const selectTab = useCallback((tab: ChannelTabKey) => {
    setSelectedTab(tab);
    setOpenedTabs((currentTabs) =>
      currentTabs.has(tab) ? currentTabs : new Set([...currentTabs, tab]),
    );
  }, []);

  return { selectedTab, openedTabs, selectTab };
}
