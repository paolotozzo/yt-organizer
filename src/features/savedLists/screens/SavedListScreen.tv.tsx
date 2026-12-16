import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TvScreenHeading } from '@/components/tv/TvScreenHeading';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import { findSavedVideoList, type SavedVideo } from '@/features/savedLists/savedVideoLists';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { TvVideoGrid } from '@/features/videos/components/tv/TvVideoGrid';
import { colors } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

/** One of the user's lists on Google TV, newest saved first, as a grid. */
export function SavedListScreen() {
  const { t } = useTranslation();
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const { library } = useSavedVideoLists();
  const list = findSavedVideoList(library, listId);

  return (
    <View style={styles.screen}>
      <TvVideoGrid
        videos={list?.videos ?? NO_VIDEOS}
        emptyMessage={list ? t('savedLists.emptyTv') : t('savedLists.notFoundMessage')}
        header={
          <TvScreenHeading
            title={list?.name ?? t('savedLists.notFoundTitle')}
            subtitle={list ? formatVideoCount(list.videos.length) : undefined}
          />
        }
      />
    </View>
  );
}

const NO_VIDEOS: SavedVideo[] = [];

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
