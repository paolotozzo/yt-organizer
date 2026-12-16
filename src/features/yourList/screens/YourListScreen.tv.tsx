import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TvSectionedGrid, type TvGridSection } from '@/components/tv/TvGrid';
import { TvScreenHeading } from '@/components/tv/TvScreenHeading';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { buildTvThumbnailUrl } from '@/features/videos/components/tv/TvVideoCard';
import { TV_VIDEO_GRID_COLUMNS } from '@/features/videos/components/tv/TvVideoGrid';
import { TvCollectionCard } from '@/features/yourList/components/tv/TvCollectionCard';
import {
  useDeviceCollections,
  useYoutubeCollections,
  type VideoCollection,
} from '@/features/yourList/useVideoCollections';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

/**
 * Your list on Google TV: every list of videos as a stacked card. First the ones kept on this TV
 * (videos to finish and the user's saved lists), then, set apart, the user's YouTube playlists.
 * Selecting one opens its videos. Lists without videos are left out: there is nothing to play
 * in them, and they are filled from the phone or on YouTube.
 */
export function YourListScreen() {
  const { t } = useTranslation();
  const device = useDeviceCollections(getTvThumbnailUrl);
  const youtube = useYoutubeCollections();

  const sections = useMemo<TvGridSection<VideoCollection>[]>(() => {
    const deviceCollections = device.collections.filter(hasVideos);
    const youtubeCollections = youtube.collections.filter(hasVideos);

    return [
      {
        heading: (
          <SectionHeading
            title={t('yourList.onThisTv')}
            message={
              device.isLoaded && deviceCollections.length === 0 ? t('yourList.emptyTv') : null
            }
          />
        ),
        items: deviceCollections,
      },
      {
        heading: (
          <View style={styles.separatedHeading}>
            <SectionHeading
              title={t('yourList.youtubeLists')}
              message={
                youtubeCollections.length === 0 ? describeMissingPlaylists(youtube.state) : null
              }
            />
            <RefreshProblemText
              problem={youtube.problem}
              listedThings="playlists"
              style={styles.problem}
            />
          </View>
        ),
        items: youtubeCollections,
      },
    ];
  }, [device.collections, device.isLoaded, t, youtube.collections, youtube.problem, youtube.state]);

  return (
    <View style={styles.screen}>
      <TvSectionedGrid
        sections={sections}
        columns={TV_VIDEO_GRID_COLUMNS}
        horizontalPadding={tvSpacing.large}
        renderItem={(collection, _, itemWidth) => (
          <TvCollectionCard collection={collection} onPress={openCollection} width={itemWidth} />
        )}
        ListHeaderComponent={<TvScreenHeading title={t('yourList.title')} />}
      />
    </View>
  );
}

function SectionHeading({ title, message }: { title: string; message: string | null }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

function getTvThumbnailUrl(video: ChannelVideo): string {
  return buildTvThumbnailUrl(video.videoId);
}

function hasVideos(collection: VideoCollection): boolean {
  return collection.videoCount > 0;
}

function openCollection(collection: VideoCollection): void {
  router.push(collection.href);
}

/** Why no playlists show. Failed loads are tried again on their own (see YoutubeResource). */
function describeMissingPlaylists(
  state: ReturnType<typeof useYoutubeCollections>['state'],
): string {
  switch (state.status) {
    case 'loading':
      return i18n.t('yourList.loadingPlaylists');
    case 'failed':
      return state.errorMessage;
    case 'loaded':
      return i18n.t('yourList.noPlaylistsWithVideos');
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  sectionHeading: {
    gap: tvSpacing.small / 2,
  },
  // The line sets YouTube's playlists apart from the lists kept in the app.
  separatedHeading: {
    paddingTop: tvSpacing.medium,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
  message: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  problem: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    fontSize: tvFontSizes.body,
  },
});
