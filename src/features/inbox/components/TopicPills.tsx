import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { FILTER_PILL_HEIGHT, FilterPill } from '@/components/FilterPill';
import { FilterPillRow } from '@/components/FilterPillRow';
import type { TopicFolder } from '@/features/folders/folderLibrary';
import {
  ALL_CHANNELS_FILTER,
  isSameChannelFilter,
  type ChannelFilter,
} from '@/features/inbox/channelFilter';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type TopicPillsProps = {
  folders: readonly TopicFolder[];
  selectedFilter: ChannelFilter;
  /** Adds an "Unassigned" pill, for channels that are in no folder yet. */
  hasUnassignedPill: boolean;
  onSelect: (filter: ChannelFilter) => void;
  /** Long press on a folder pill: rename, pin or delete it. */
  onFolderLongPress: (folderId: string) => void;
  onCreateFolder: () => void;
};

const UNASSIGNED_FILTER: ChannelFilter = { kind: 'unassigned' };

/**
 * A horizontal, scrollable row of topics: "All" first, then the folders (pinned ones lead),
 * then "Unassigned". A "+" button to create a folder stays fixed at the right edge.
 */
export function TopicPills({
  folders,
  selectedFilter,
  hasUnassignedPill,
  onSelect,
  onFolderLongPress,
  onCreateFolder,
}: TopicPillsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <FilterPillRow accessibilityLabel={t('navigation.topics')} contentContainerStyle={styles.rowClearOfButton}>
        <FilterPill
          label={t('inbox.filterAll')}
          isSelected={isSameChannelFilter(selectedFilter, ALL_CHANNELS_FILTER)}
          onPress={() => onSelect(ALL_CHANNELS_FILTER)}
        />
        {folders.map((folder) => {
          const folderFilter: ChannelFilter = { kind: 'folder', folderId: folder.id };

          return (
            <FilterPill
              key={folder.id}
              label={folder.name}
              iconName={folder.isPinned ? 'pin' : undefined}
              isSelected={isSameChannelFilter(selectedFilter, folderFilter)}
              onPress={() => onSelect(folderFilter)}
              onLongPress={() => onFolderLongPress(folder.id)}
              accessibilityHint={t('inbox.topicPillHint')}
            />
          );
        })}
        {hasUnassignedPill ? (
          <FilterPill
            label={t('inbox.filterUnassigned')}
            isSelected={isSameChannelFilter(selectedFilter, UNASSIGNED_FILTER)}
            onPress={() => onSelect(UNASSIGNED_FILTER)}
          />
        ) : null}
      </FilterPillRow>
      <View style={styles.fixedActions}>
        {/* Pills fade out as they scroll under the button instead of being cut off. */}
        <LinearGradient
          colors={[TRANSPARENT_BACKGROUND, colors.background]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.fade}
          pointerEvents="none"
        />
        <View style={styles.newFolderButtonContainer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('topics.createTopic')}
            onPress={onCreateFolder}
            style={({ pressed }) => [styles.newFolderButton, pressed && styles.pressedButton]}
          >
            <MaterialCommunityIcons name="plus" size={20} color={colors.accent} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const FADE_WIDTH = 24;
/** The background at zero opacity, so the fade blends into it on every device. */
const TRANSPARENT_BACKGROUND = 'rgba(15, 15, 18, 0)';

const styles = StyleSheet.create({
  container: {
    // The fixed button is positioned against this box, over the scrolling pills.
    position: 'relative',
  },
  rowClearOfButton: {
    // Lets the last pill scroll fully clear of the fixed button.
    paddingRight: FILTER_PILL_HEIGHT + FADE_WIDTH + spacing.medium,
  },
  fixedActions: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    flexDirection: 'row',
  },
  fade: {
    width: FADE_WIDTH,
  },
  newFolderButtonContainer: {
    justifyContent: 'center',
    paddingRight: spacing.medium,
    backgroundColor: colors.background,
  },
  newFolderButton: {
    width: FILTER_PILL_HEIGHT,
    height: FILTER_PILL_HEIGHT,
    borderRadius: FILTER_PILL_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  pressedButton: {
    backgroundColor: colors.surfaceBorder,
  },
});
