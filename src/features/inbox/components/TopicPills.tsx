import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Dropdown, type DropdownOption } from '@/components/Dropdown';
import { FILTER_PILL_HEIGHT, FilterPill } from '@/components/FilterPill';
import { FilterPillRow } from '@/components/FilterPillRow';
import { IconButton } from '@/components/IconButton';
import type { TopicFolder } from '@/features/folders/folderLibrary';
import { countChannelsPerFolder } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import {
  ALL_CHANNELS_FILTER,
  isSameChannelFilter,
  type ChannelFilter,
} from '@/features/inbox/channelFilter';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { useExplainLockedTopic } from '@/features/pro/components/LockedTopicDialog';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';
import { useTranslation } from 'react-i18next';

type TopicPillsProps = {
  folders: readonly TopicFolder[];
  /** Topics beyond the Free plan's limit, shown greyed out after the others. */
  lockedFolders: readonly TopicFolder[];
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
 * then "Unassigned". A "+" button to create a folder stays fixed at the right edge. The web
 * app's desktop layout shows the same choices as a dropdown (TopicDropdown).
 */
export function TopicPills(props: TopicPillsProps) {
  const { isDesktop } = useDesktopLayout();
  return isDesktop ? <TopicDropdown {...props} /> : <TopicPillRow {...props} />;
}

function TopicPillRow({
  folders,
  lockedFolders,
  selectedFilter,
  hasUnassignedPill,
  onSelect,
  onFolderLongPress,
  onCreateFolder,
}: TopicPillsProps) {
  const { t } = useTranslation();
  const explainLockedTopic = useExplainLockedTopic();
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
        {lockedFolders.map((folder) => (
          <FilterPill
            key={folder.id}
            label={folder.name}
            iconName="lock-outline"
            isSelected={false}
            isDimmed
            onPress={() => explainLockedTopic(folder.name)}
            accessibilityHint={t('pro.lockedHint')}
          />
        ))}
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

const ALL_CHANNELS_KEY = 'all';
const UNASSIGNED_KEY = 'unassigned';

/**
 * The topics as a dropdown, with how many channels each has. Beside it, the chosen topic's
 * options (rename, pin, delete), which the pills have on a long press, and "+" for a new topic.
 */
function TopicDropdown({
  folders,
  lockedFolders,
  selectedFilter,
  hasUnassignedPill,
  onSelect,
  onFolderLongPress,
  onCreateFolder,
}: TopicPillsProps) {
  const { t } = useTranslation();
  const explainLockedTopic = useExplainLockedTopic();
  const { library, subscribedChannels } = useChannelInbox();
  const options = useMemo<DropdownOption<string>[]>(() => {
    const channelCountByFolderId = countChannelsPerFolder(library, subscribedChannels);

    return [
      {
        value: ALL_CHANNELS_KEY,
        label: t('inbox.allChannels'),
        iconName: 'account-box-multiple-outline',
        detail: String(subscribedChannels.length),
      },
      ...folders.map((folder) => ({
        value: folder.id,
        label: folder.name,
        iconName: folder.isPinned ? ('pin' as const) : ('folder-outline' as const),
        detail: String(channelCountByFolderId.get(folder.id) ?? 0),
      })),
      ...(hasUnassignedPill
        ? [
            {
              value: UNASSIGNED_KEY,
              label: t('inbox.filterUnassigned'),
              iconName: 'folder-question-outline' as const,
            },
          ]
        : []),
      ...lockedFolders.map((folder) => ({
        value: folder.id,
        label: folder.name,
        iconName: 'lock-outline' as const,
        detail: t('pro.lockedLabel'),
        isDimmed: true,
      })),
    ];
  }, [folders, hasUnassignedPill, library, lockedFolders, subscribedChannels, t]);
  const selectedFolder =
    selectedFilter.kind === 'folder'
      ? folders.find((folder) => folder.id === selectedFilter.folderId)
      : undefined;

  function selectOption(key: string) {
    const lockedFolder = lockedFolders.find((folder) => folder.id === key);

    if (lockedFolder) {
      explainLockedTopic(lockedFolder.name);
    } else if (key === ALL_CHANNELS_KEY) {
      onSelect(ALL_CHANNELS_FILTER);
    } else if (key === UNASSIGNED_KEY) {
      onSelect(UNASSIGNED_FILTER);
    } else {
      onSelect({ kind: 'folder', folderId: key });
    }
  }

  return (
    <View style={styles.dropdownBar}>
      <Dropdown
        options={options}
        selectedValue={
          selectedFilter.kind === 'folder'
            ? selectedFilter.folderId
            : selectedFilter.kind === 'unassigned'
              ? UNASSIGNED_KEY
              : ALL_CHANNELS_KEY
        }
        onSelect={selectOption}
        accessibilityLabel={t('inbox.topicFilter')}
        iconName="folder-outline"
        style={styles.dropdown}
      />
      {selectedFolder ? (
        <IconButton
          iconName="dots-horizontal"
          accessibilityLabel={t('topics.optionsFor', { topic: selectedFolder.name })}
          onPress={() => onFolderLongPress(selectedFolder.id)}
          style={styles.squareButton}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('topics.createTopic')}
        onPress={onCreateFolder}
        style={(state) => [
          styles.squareButton,
          styles.borderedButton,
          (isHovered(state) || state.pressed) && styles.hoveredBorderedButton,
        ]}
      >
        <MaterialCommunityIcons name="plus" size={20} color={colors.accent} />
      </Pressable>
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
  dropdownBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    paddingHorizontal: spacing.medium,
  },
  dropdown: {
    flex: 1,
  },
  // As tall as the dropdown beside them.
  squareButton: {
    width: 40,
    minWidth: 40,
    height: 40,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  borderedButton: {
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  hoveredBorderedButton: {
    borderColor: colors.controlBorderHovered,
    backgroundColor: colors.surfaceHovered,
  },
});
