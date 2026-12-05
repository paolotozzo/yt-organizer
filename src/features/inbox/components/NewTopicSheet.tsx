import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { NameForm, type NameValidationResult } from '@/components/NameForm';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SearchField } from '@/components/SearchField';
import { FOLDER_NAME_FIELD } from '@/features/folders/folderLibrary';
import { filterChannelsByName } from '@/features/inbox/channelNameSearch';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { colors, spacing } from '@/theme/colors';

const CHANNEL_AVATAR_SIZE = 36;
/** Keeps the channel list inside the sheet, with the buttons in view below it. */
const CHANNEL_LIST_MAX_HEIGHT = 360;

type NewTopicStep =
  | { kind: 'naming' }
  | { kind: 'pickingChannels'; folderId: string; folderName: string };

type NewTopicSheetProps = {
  isVisible: boolean;
  onClose: () => void;
};

/**
 * Creates a topic in two steps: name it, then pick the channels that belong in it. It is the
 * first-run guide's action and the empty Topics and Today screens' action, so a new account
 * ends up with a topic that has channels, which Topics and Today need to show anything.
 */
export function NewTopicSheet({ isVisible, onClose }: NewTopicSheetProps) {
  const [step, setStep] = useState<NewTopicStep>({ kind: 'naming' });

  function close() {
    setStep({ kind: 'naming' });
    onClose();
  }

  return (
    <BottomSheet
      isVisible={isVisible}
      title={step.kind === 'naming' ? 'New topic' : `Channels for ${step.folderName}`}
      onClose={close}
    >
      {/* Mounted only while visible, so every opening starts from a blank name. */}
      {isVisible && step.kind === 'naming' ? (
        <TopicNameStep
          onCreated={(folderId, folderName) =>
            setStep({ kind: 'pickingChannels', folderId, folderName })
          }
          onCancel={close}
        />
      ) : null}
      {isVisible && step.kind === 'pickingChannels' ? (
        <ChannelPickerStep folderId={step.folderId} onDone={close} />
      ) : null}
    </BottomSheet>
  );
}

function TopicNameStep({
  onCreated,
  onCancel,
}: {
  onCreated: (folderId: string, folderName: string) => void;
  onCancel: () => void;
}) {
  const { createFolder } = useChannelInbox();

  function createTopic(proposedName: string): NameValidationResult {
    const result = createFolder(proposedName);

    if (result.isValid && result.folderId) {
      onCreated(result.folderId, result.folderName);
    }

    return result;
  }

  return (
    <NameForm {...FOLDER_NAME_FIELD} submitLabel="Next" onSubmit={createTopic} onCancel={onCancel} />
  );
}

function ChannelPickerStep({ folderId, onDone }: { folderId: string; onDone: () => void }) {
  const { subscribedChannels, changeFolderMemberships } = useChannelInbox();
  const [searchQuery, setSearchQuery] = useState('');
  const [pickedChannelIds, setPickedChannelIds] = useState<ReadonlySet<string>>(new Set());
  const visibleChannels = useMemo(
    () => filterChannelsByName(subscribedChannels, searchQuery),
    [searchQuery, subscribedChannels],
  );

  function toggleChannel(channelId: string) {
    setPickedChannelIds((current) => {
      const next = new Set(current);

      if (!next.delete(channelId)) {
        next.add(channelId);
      }

      return next;
    });
  }

  function addPickedChannels() {
    changeFolderMemberships([...pickedChannelIds], { [folderId]: 'add' });
    onDone();
  }

  return (
    <View style={styles.picker}>
      <Text style={styles.hint}>Pick a few channels to start. You can add more from Home later.</Text>
      <SearchField query={searchQuery} onQueryChange={setSearchQuery} placeholder="Search channels" />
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
        <PrimaryButton label="Skip" variant="outlined" onPress={onDone} style={styles.button} />
        <PrimaryButton
          label={describeAddButton(pickedChannelIds.size)}
          isDisabled={pickedChannelIds.size === 0}
          onPress={addPickedChannels}
          style={styles.button}
        />
      </View>
    </View>
  );
}

function describeAddButton(pickedCount: number): string {
  if (pickedCount === 0) {
    return 'Add channels';
  }

  return pickedCount === 1 ? 'Add 1 channel' : `Add ${pickedCount} channels`;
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
