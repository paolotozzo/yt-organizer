import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SearchField } from '@/components/SearchField';
import { isChannelInFolder } from '@/features/folders/folderLibrary';
import { filterChannelsByName } from '@/features/inbox/channelNameSearch';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

const CHANNEL_AVATAR_SIZE = 36;
/** Keeps the channel list inside the sheet, with the buttons in view below it. */
const CHANNEL_LIST_MAX_HEIGHT = 360;

type TopicChannelPickerProps = {
  folderId: string;
  /** A line above the search field explaining what to do. */
  hint: string;
  /** "new": a topic just created, nothing ticked yet. "existing": its channels start ticked. */
  mode: 'new' | 'existing';
  onDone: () => void;
};

/**
 * A searchable list of every subscribed channel with a tick box each, to choose which channels
 * belong in one topic. Channels already in the topic start ticked and are listed first.
 */
export function TopicChannelPicker({ folderId, hint, mode, onDone }: TopicChannelPickerProps) {
  const { t } = useTranslation();
  const { library, subscribedChannels, changeFolderMemberships } = useChannelInbox();
  const [initialChannelIds] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        subscribedChannels
          .filter((channel) => isChannelInFolder(library, channel.channelId, folderId))
          .map((channel) => channel.channelId),
      ),
  );
  const [pickedChannelIds, setPickedChannelIds] = useState(initialChannelIds);
  const [searchQuery, setSearchQuery] = useState('');
  // Members first, in an order fixed at opening, so ticking a box never moves the row away.
  const orderedChannels = useMemo(
    () => [
      ...subscribedChannels.filter((channel) => initialChannelIds.has(channel.channelId)),
      ...subscribedChannels.filter((channel) => !initialChannelIds.has(channel.channelId)),
    ],
    [initialChannelIds, subscribedChannels],
  );
  const visibleChannels = useMemo(
    () => filterChannelsByName(orderedChannels, searchQuery),
    [orderedChannels, searchQuery],
  );
  const addedChannelIds = [...pickedChannelIds].filter((id) => !initialChannelIds.has(id));
  const removedChannelIds = [...initialChannelIds].filter((id) => !pickedChannelIds.has(id));
  const hasChanges = addedChannelIds.length > 0 || removedChannelIds.length > 0;

  function toggleChannel(channelId: string) {
    setPickedChannelIds((current) => {
      const next = new Set(current);

      if (!next.delete(channelId)) {
        next.add(channelId);
      }

      return next;
    });
  }

  function applyChanges() {
    if (addedChannelIds.length > 0) {
      changeFolderMemberships(addedChannelIds, { [folderId]: 'add' });
    }

    if (removedChannelIds.length > 0) {
      changeFolderMemberships(removedChannelIds, { [folderId]: 'remove' });
    }

    onDone();
  }

  return (
    <View style={styles.picker}>
      <Text style={styles.hint}>{hint}</Text>
      <SearchField query={searchQuery} onQueryChange={setSearchQuery} placeholder={t('inbox.searchChannels')} />
      <FlatList
        data={visibleChannels}
        keyExtractor={(channel) => channel.channelId}
        extraData={pickedChannelIds}
        renderItem={({ item }) => (
          <PickableChannelRow
            channel={item}
            isPicked={pickedChannelIds.has(item.channelId)}
            onToggle={toggleChannel}
          />
        )}
        keyboardShouldPersistTaps="handled"
        style={styles.channelList}
      />
      <View style={styles.buttons}>
        <PrimaryButton
          label={mode === 'new' ? t('common.skip') : t('common.cancel')}
          variant="outlined"
          onPress={onDone}
          style={styles.button}
        />
        <PrimaryButton
          label={mode === 'new' ? describeAddButton(addedChannelIds.length) : t('common.save')}
          isDisabled={!hasChanges}
          onPress={applyChanges}
          style={styles.button}
        />
      </View>
    </View>
  );
}

function describeAddButton(pickedCount: number): string {
  return pickedCount === 0
    ? i18n.t('topics.addChannels')
    : i18n.t('topics.addChannelCount', { count: pickedCount });
}

type PickableChannelRowProps = {
  channel: SubscribedChannel;
  isPicked: boolean;
  onToggle: (channelId: string) => void;
};

const PickableChannelRow = memo(function PickableChannelRow({
  channel,
  isPicked,
  onToggle,
}: PickableChannelRowProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={channel.title}
      accessibilityState={{ checked: isPicked }}
      onPress={() => onToggle(channel.channelId)}
      style={({ pressed }) => [styles.channelRow, pressed && styles.pressedRow]}
    >
      <Avatar imageUrl={channel.thumbnailUrl} name={channel.title} size={CHANNEL_AVATAR_SIZE} />
      <Text style={styles.channelTitle} numberOfLines={1}>
        {channel.title}
      </Text>
      <MaterialCommunityIcons
        name={isPicked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={24}
        color={isPicked ? colors.accent : colors.textSecondary}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  picker: {
    flexShrink: 1,
    gap: spacing.medium,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  channelList: {
    maxHeight: CHANNEL_LIST_MAX_HEIGHT,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
    paddingHorizontal: spacing.small,
    borderRadius: 12,
  },
  pressedRow: {
    backgroundColor: colors.surfaceBorder,
  },
  channelTitle: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  button: {
    flex: 1,
  },
});
