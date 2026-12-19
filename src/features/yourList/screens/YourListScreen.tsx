import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { CardGrid } from '@/components/CardGrid';
import { CollectionCard } from '@/components/CollectionCard';
import { CollectionRow } from '@/components/CollectionRow';
import { IconButton } from '@/components/IconButton';
import { ListStatus } from '@/components/ListStatus';
import { NameSheet } from '@/components/NameSheet';
import { PillButton } from '@/components/PillButton';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import { LIST_NAME_FIELD } from '@/features/savedLists/savedVideoLists';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import {
  useDeviceCollections,
  useYoutubeCollections,
  type VideoCollection,
} from '@/features/yourList/useVideoCollections';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import {
  DESKTOP_PAGE_PADDING,
  DesktopPageHeader,
  RefreshButton,
} from '@/features/layout/DesktopPageHeader';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type CollectionSection = {
  key: 'device' | 'youtube';
  data: VideoCollection[];
};

/**
 * The Your list tab: every list of videos as a stacked thumbnail, like the Topics tab. First the
 * ones kept on this phone (videos to finish and the user's saved lists), then, set apart, the
 * user's YouTube playlists. Tapping one opens its videos.
 */
export function YourListScreen() {
  const { t } = useTranslation();
  const device = useDeviceCollections(getThumbnailUrl);
  const youtube = useYoutubeCollections();
  const [isNewListSheetVisible, setIsNewListSheetVisible] = useState(false);
  const { createList } = useSavedVideoLists();

  const sections = useMemo<CollectionSection[]>(
    () => [
      { key: 'device', data: device.collections },
      { key: 'youtube', data: youtube.collections },
    ],
    [device.collections, youtube.collections],
  );

  const { isDesktop } = useDesktopLayout();
  const newListSheet = (
    <NameSheet
      {...LIST_NAME_FIELD}
      isVisible={isNewListSheetVisible}
      title={t('yourList.newList')}
      submitLabel={t('common.create')}
      onSubmit={createList}
      onClose={() => setIsNewListSheetVisible(false)}
    />
  );

  // The web app's desktop layout: each group of lists as cards side by side.
  if (isDesktop) {
    const renderCard = (collection: VideoCollection, cardWidth: number) => (
      <CollectionCard
        width={cardWidth}
        name={collection.name}
        details={collection.details}
        imageUrl={collection.coverUrl}
        iconName={collection.iconName}
        accessibilityHint={t('yourList.openHint')}
        onPress={() => router.push(collection.href)}
      />
    );

    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.desktopContent}>
          <DesktopPageHeader title={t('yourList.title')} subtitle={t('yourList.subtitle')}>
            <RefreshButton isRefreshing={youtube.isRefreshing} onRefresh={youtube.refresh} />
            <PillButton
              iconName="plus"
              label={t('yourList.newList')}
              onPress={() => setIsNewListSheetVisible(true)}
            />
          </DesktopPageHeader>

          <Text style={styles.desktopSectionTitle} accessibilityRole="header">
            {t('yourList.inVidBento')}
          </Text>
          {device.isLoaded && device.collections.length === 0 ? (
            <ListStatus status="empty" message={t('yourList.emptyPhone')} />
          ) : (
            <CardGrid
              items={device.collections}
              keyExtractor={(collection) => collection.key}
              renderCard={renderCard}
            />
          )}

          <View style={styles.desktopYoutubeHeader}>
            <Text style={styles.desktopSectionTitle} accessibilityRole="header">
              {t('yourList.youtubeLists')}
            </Text>
            <RefreshProblemText
              problem={youtube.problem}
              listedThings="playlists"
              style={styles.problem}
            />
          </View>
          <CardGrid
            items={youtube.collections}
            keyExtractor={(collection) => collection.key}
            renderCard={renderCard}
          />
          <YoutubeSectionStatus state={youtube.state} onRetry={youtube.refresh} />
        </ScrollView>
        {newListSheet}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <SectionList
        sections={sections}
        keyExtractor={(collection) => collection.key}
        renderItem={({ item: collection }) => (
          <CollectionRow
            name={collection.name}
            details={collection.details}
            imageUrl={collection.coverUrl}
            iconName={collection.iconName}
            accessibilityHint={t('yourList.openHint')}
            onPress={() => router.push(collection.href)}
          />
        )}
        renderSectionHeader={({ section }) =>
          section.key === 'device' ? (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {t('yourList.onThisPhone')}
              </Text>
              <IconButton
                iconName="bookmark-plus-outline"
                color={colors.accent}
                accessibilityLabel={t('yourList.createList')}
                onPress={() => setIsNewListSheetVisible(true)}
              />
            </View>
          ) : (
            <View style={styles.youtubeSectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {t('yourList.youtubeLists')}
              </Text>
              <RefreshProblemText
                problem={youtube.problem}
                listedThings="playlists"
                style={styles.problem}
              />
            </View>
          )
        }
        renderSectionFooter={({ section }) =>
          section.key === 'device' ? (
            device.isLoaded && section.data.length === 0 ? (
              <ListStatus status="empty" message={t('yourList.emptyPhone')} />
            ) : null
          ) : (
            <YoutubeSectionStatus state={youtube.state} onRetry={youtube.refresh} />
          )
        }
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {t('yourList.title')}
            </Text>
            <Text style={styles.subtitle}>{t('yourList.subtitle')}</Text>
          </View>
        }
        refreshControl={
          <AccentRefreshControl refreshing={youtube.isRefreshing} onRefresh={youtube.refresh} />
        }
        contentContainerStyle={styles.content}
      />

      {newListSheet}
    </SafeAreaView>
  );
}

function getThumbnailUrl(video: ChannelVideo): string | null {
  return video.thumbnailUrl;
}

type YoutubeSectionStatusProps = {
  state: ReturnType<typeof useYoutubeCollections>['state'];
  onRetry: () => void;
};

/** What shows in place of the playlists while there are none. */
function YoutubeSectionStatus({ state, onRetry }: YoutubeSectionStatusProps) {
  const { t } = useTranslation();
  switch (state.status) {
    case 'loading':
      return <ListStatus status="loading" />;
    case 'failed':
      return <ListStatus status="failed" errorMessage={state.errorMessage} onRetry={onRetry} />;
    case 'loaded':
      return state.value.length === 0 ? (
        <ListStatus status="empty" message={t('yourList.noPlaylists')} />
      ) : null;
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.extraLarge,
  },
  header: {
    gap: 2,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.small,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    paddingHorizontal: spacing.medium,
    marginTop: spacing.medium,
  },
  // The line sets YouTube's playlists apart from the lists kept in the app.
  youtubeSectionHeader: {
    gap: spacing.extraSmall,
    marginTop: spacing.large,
    marginHorizontal: spacing.medium,
    marginBottom: spacing.small,
    paddingTop: spacing.large,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  problem: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  desktopContent: {
    padding: DESKTOP_PAGE_PADDING,
    paddingBottom: spacing.extraLarge,
  },
  desktopSectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: spacing.medium,
  },
  // The line sets YouTube's playlists apart from the lists kept in the app.
  desktopYoutubeHeader: {
    marginTop: spacing.large,
    paddingTop: spacing.large,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
});
