import { memo, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvDialog } from '@/components/tv/TvDialog';
import { TV_LIST_ROW_HEIGHT, TvCheckRow, TvListRow } from '@/components/tv/TvListRow';
import { TvNameForm } from '@/components/tv/TvNameForm';
import { TvTextField } from '@/components/tv/TvTextField';
import {
  findFolder,
  FOLDER_NAME_FIELD,
  getFolderIdsOfChannel,
  isChannelInFolder,
  type FolderLibrary,
  type TopicFolder,
} from '@/features/folders/folderLibrary';
import { countChannelsPerFolder, describeChannelCount } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { filterChannelsByName } from '@/features/inbox/channelNameSearch';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useStableCallback } from '@/utils/useStableCallback';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

const ROW_GAP = tvSpacing.small / 2;
const CHANNEL_ROW_STEP = TV_LIST_ROW_HEIGHT + ROW_GAP;

/** What the dialog shows. Back steps out one level: a topic's pages, its actions, the list. */
type ManageStep =
  | { kind: 'list'; lastFolderId?: string }
  | { kind: 'create' }
  | { kind: 'actions'; folderId: string }
  | { kind: 'rename'; folderId: string }
  | { kind: 'delete'; folderId: string }
  | { kind: 'channels'; folderId: string };

type TvManageTopicsDialogProps = {
  onClose: () => void;
};

/**
 * Manages topics on the TV in one dialog: New topic on top, then each topic, whose actions add or
 * remove its channels, rename, pin or delete it. A new topic goes straight to picking its
 * channels, so it is never left empty. Mount it only while open, so it always starts on the list.
 */
export function TvManageTopicsDialog({ onClose }: TvManageTopicsDialogProps) {
  const { t } = useTranslation();
  const { library } = useChannelInbox();
  const [step, setStep] = useState<ManageStep>({ kind: 'list' });
  const folder = 'folderId' in step ? findFolder(library, step.folderId) : undefined;

  if (step.kind === 'list' || ('folderId' in step && !folder)) {
    return (
      <TvDialog isVisible title={t('topics.manage')} onClose={onClose}>
        <TopicList
          focusedFolderId={step.kind === 'list' ? step.lastFolderId : undefined}
          onNewTopic={() => setStep({ kind: 'create' })}
          onOpenTopic={(folderId) => setStep({ kind: 'actions', folderId })}
        />
      </TvDialog>
    );
  }

  if (step.kind === 'create') {
    const backToList = () => setStep({ kind: 'list' });
    return (
      <TvDialog isVisible title={t('topics.newTopic')} onClose={backToList}>
        <CreateTopicForm
          onCreated={(folderId) => setStep({ kind: 'channels', folderId })}
          onCancel={backToList}
        />
      </TvDialog>
    );
  }

  // Every other step is about one existing topic (checked above).
  const topic = folder as TopicFolder;
  const backToActions = () => setStep({ kind: 'actions', folderId: topic.id });

  switch (step.kind) {
    case 'actions':
      return (
        <TvDialog
          isVisible
          title={topic.name}
          onClose={() => setStep({ kind: 'list', lastFolderId: topic.id })}
        >
          <TopicActions
            topic={topic}
            onAddChannels={() => setStep({ kind: 'channels', folderId: topic.id })}
            onRename={() => setStep({ kind: 'rename', folderId: topic.id })}
            onDelete={() => setStep({ kind: 'delete', folderId: topic.id })}
          />
        </TvDialog>
      );
    case 'rename':
      return (
        <TvDialog isVisible title={t('topics.renameNamed', { topic: topic.name })} onClose={backToActions}>
          <RenameTopicForm topic={topic} onDone={backToActions} />
        </TvDialog>
      );
    case 'delete':
      return (
        <TvDialog isVisible title={t('topics.deleteNamed', { topic: topic.name })} onClose={backToActions}>
          <DeleteTopicConfirmation
            topic={topic}
            onDeleted={() => setStep({ kind: 'list' })}
            onCancel={backToActions}
          />
        </TvDialog>
      );
    case 'channels':
      return (
        <TvDialog isVisible isWide title={t('topics.channelsIn', { topic: topic.name })} onClose={backToActions}>
          <TopicChannelPicker topic={topic} />
        </TvDialog>
      );
  }
}

type TopicListProps = {
  /** The topic whose actions were just closed, which takes the focus back. */
  focusedFolderId?: string;
  onNewTopic: () => void;
  onOpenTopic: (folderId: string) => void;
};

function TopicList({ focusedFolderId, onNewTopic, onOpenTopic }: TopicListProps) {
  const { t } = useTranslation();
  const { library, subscribedChannels } = useChannelInbox();
  const channelCountByFolderId = useMemo(
    () => countChannelsPerFolder(library, subscribedChannels),
    [library, subscribedChannels],
  );
  const isReturningToTopic =
    focusedFolderId !== undefined && findFolder(library, focusedFolderId) !== undefined;

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
      <TvListRow
        label={t('topics.newTopic')}
        iconName="plus"
        isProminent
        hasTVPreferredFocus={!isReturningToTopic}
        onPress={onNewTopic}
      />
      {library.folders.map((folder) => (
        <TvListRow
          key={folder.id}
          label={folder.name}
          iconName={folder.isPinned ? 'pin' : 'folder-outline'}
          detail={describeChannelCount(channelCountByFolderId.get(folder.id) ?? 0)}
          hasTVPreferredFocus={isReturningToTopic && folder.id === focusedFolderId}
          onPress={() => onOpenTopic(folder.id)}
        />
      ))}
      {library.folders.length === 0 ? (
        <Text style={styles.message}>
          {t('topics.emptyTv')}
        </Text>
      ) : null}
    </ScrollView>
  );
}

type TopicActionsProps = {
  topic: TopicFolder;
  onAddChannels: () => void;
  onRename: () => void;
  onDelete: () => void;
};

function TopicActions({ topic, onAddChannels, onRename, onDelete }: TopicActionsProps) {
  const { t } = useTranslation();
  const { setFolderPinned } = useChannelInbox();

  return (
    <View style={styles.listContent}>
      <TvListRow
        label={t('topics.addOrRemoveChannels')}
        iconName="playlist-check"
        hasTVPreferredFocus
        onPress={onAddChannels}
      />
      <TvListRow label={t('common.rename')} iconName="pencil-outline" onPress={onRename} />
      <TvListRow
        label={topic.isPinned ? t('topics.unpin') : t('topics.pinToTop')}
        iconName={topic.isPinned ? 'pin-off-outline' : 'pin-outline'}
        onPress={() => setFolderPinned(topic.id, !topic.isPinned)}
      />
      <TvListRow label={t('topics.delete')} iconName="delete-outline" onPress={onDelete} />
    </View>
  );
}

type CreateTopicFormProps = {
  onCreated: (folderId: string) => void;
  onCancel: () => void;
};

function CreateTopicForm({ onCreated, onCancel }: CreateTopicFormProps) {
  const { t } = useTranslation();
  const { createFolder } = useChannelInbox();

  return (
    <TvNameForm
      {...FOLDER_NAME_FIELD}
      submitLabel={t('common.create')}
      onSubmit={(proposedName) => {
        const result = createFolder(proposedName);

        if (result.isValid && result.folderId) {
          onCreated(result.folderId);
        }

        return result;
      }}
      onCancel={onCancel}
    />
  );
}

type RenameTopicFormProps = {
  topic: TopicFolder;
  onDone: () => void;
};

function RenameTopicForm({ topic, onDone }: RenameTopicFormProps) {
  const { t } = useTranslation();
  const { renameFolder } = useChannelInbox();

  return (
    <TvNameForm
      {...FOLDER_NAME_FIELD}
      initialName={topic.name}
      submitLabel={t('common.rename')}
      onSubmit={(proposedName) => {
        const result = renameFolder(topic.id, proposedName);

        if (result.isValid) {
          onDone();
        }

        return result;
      }}
      onCancel={onDone}
    />
  );
}

type DeleteTopicConfirmationProps = {
  topic: TopicFolder;
  onDeleted: () => void;
  onCancel: () => void;
};

/** Asks once, with the focus on Cancel, so a stray OK deletes nothing. */
function DeleteTopicConfirmation({ topic, onDeleted, onCancel }: DeleteTopicConfirmationProps) {
  const { t } = useTranslation();
  const { deleteFolder } = useChannelInbox();

  return (
    <>
      <Text style={styles.message}>
        {t('topics.deleteMessageTv')}
      </Text>
      <View style={styles.actions}>
        <TvButton label={t('common.cancel')} hasTVPreferredFocus onPress={onCancel} />
        <TvButton
          label={t('common.delete')}
          iconName="delete-outline"
          onPress={() => {
            deleteFolder(topic.id);
            onDeleted();
          }}
        />
      </View>
    </>
  );
}

type TopicChannelPickerProps = {
  topic: TopicFolder;
};

/**
 * Every subscribed channel with a checkbox for this topic. Each tick applies at once. The order
 * is set when the picker opens (the topic's channels, then unassigned ones, then the rest), so a
 * tick never moves the row under the focus. The keywords field is one press up from the list.
 */
function TopicChannelPicker({ topic }: TopicChannelPickerProps) {
  const { t } = useTranslation();
  const { library, subscribedChannels, changeFolderMemberships } = useChannelInbox();
  const [orderedChannels] = useState(() =>
    orderChannelsForTopic(library, subscribedChannels, topic.id),
  );
  const [query, setQuery] = useState('');
  // The first row takes the focus as the picker opens, but not once the filter is in use: each
  // letter can bring a new first row, which would pull the focus out of the field while typing.
  const [hasUsedFilter, setHasUsedFilter] = useState(false);
  const listedChannels = useMemo(
    () => filterChannelsByName(orderedChannels, query),
    [orderedChannels, query],
  );

  function filterChannels(newQuery: string) {
    setHasUsedFilter(true);
    setQuery(newQuery);
  }

  const toggleChannel = useStableCallback((channelId: string) => {
    const change = isChannelInFolder(library, channelId, topic.id) ? 'remove' : 'add';
    changeFolderMemberships([channelId], { [topic.id]: change });
  });

  return (
    <>
      <TvTextField
        value={query}
        onChangeText={filterChannels}
        placeholder={t('inbox.channelName')}
        accessibilityLabel={t('inbox.channelName')}
        iconName="magnify"
        style={styles.field}
      />
      <FlatList
        data={listedChannels}
        keyExtractor={(channel) => channel.channelId}
        renderItem={({ item: channel, index }) => (
          // The focused row moves to the middle natively, in one smooth move per press: each row
          // is a snap target and the list snaps to the focused one ("item", TV only).
          <View scrollSnapAlign="center" style={styles.channelRow}>
            <ChannelCheckRow
              channelId={channel.channelId}
              title={channel.title}
              isChecked={isChannelInFolder(library, channel.channelId, topic.id)}
              detail={describeOtherTopics(library, channel.channelId, topic.id)}
              hasTVPreferredFocus={index === 0 && !hasUsedFilter}
              onToggle={toggleChannel}
            />
          </View>
        )}
        getItemLayout={(_, index) => ({
          length: CHANNEL_ROW_STEP,
          offset: CHANNEL_ROW_STEP * index,
          index,
        })}
        snapToAlignment="item"
        // Off-screen rows stay attached, so one press always reaches the next row.
        removeClippedSubviews={false}
        ListEmptyComponent={<Text style={styles.message}>{t('topics.noChannelMatches')}</Text>}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        style={styles.channelList}
      />
    </>
  );
}

type ChannelCheckRowProps = {
  channelId: string;
  title: string;
  isChecked: boolean;
  detail?: string;
  hasTVPreferredFocus: boolean;
  onToggle: (channelId: string) => void;
};

/** Memoized: the list renders all its rows again as it scrolls, though few of them changed. */
const ChannelCheckRow = memo(function ChannelCheckRow({
  channelId,
  title,
  isChecked,
  detail,
  hasTVPreferredFocus,
  onToggle,
}: ChannelCheckRowProps) {
  return (
    <TvCheckRow
      label={title}
      isChecked={isChecked}
      detail={detail}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={() => onToggle(channelId)}
    />
  );
});

/** The topic's channels first, then unassigned channels, then the rest, each in list order. */
function orderChannelsForTopic(
  library: FolderLibrary,
  subscribedChannels: readonly SubscribedChannel[],
  folderId: string,
): SubscribedChannel[] {
  const rank = (channel: SubscribedChannel) => {
    if (isChannelInFolder(library, channel.channelId, folderId)) {
      return 0;
    }

    return getFolderIdsOfChannel(library, channel.channelId).length === 0 ? 1 : 2;
  };

  // Array sort is stable, so each group keeps the list's order.
  return [...subscribedChannels].sort((first, second) => rank(first) - rank(second));
}

/** "In Tech, Music", "Unassigned", or nothing when this is its only topic. */
function describeOtherTopics(
  library: FolderLibrary,
  channelId: string,
  folderId: string,
): string | undefined {
  const folderIds = getFolderIdsOfChannel(library, channelId);

  if (folderIds.length === 0) {
    return i18n.t('inbox.filterUnassigned');
  }

  const otherNames = folderIds
    .filter((otherFolderId) => otherFolderId !== folderId)
    .map((otherFolderId) => findFolder(library, otherFolderId)?.name)
    .filter((name) => name !== undefined);
  return otherNames.length > 0
    ? i18n.t('channels.inTopics', { topics: otherNames.join(', ') })
    : undefined;
}

const styles = StyleSheet.create({
  /** Many topics scroll inside the dialog rather than push it off the screen. */
  list: {
    maxHeight: 340,
    flexGrow: 0,
  },
  listContent: {
    gap: ROW_GAP,
  },
  /** The gap is part of the row: a separator would be one more component per row to update. */
  channelRow: {
    height: CHANNEL_ROW_STEP,
  },
  channelList: {
    maxHeight: 300,
    flexGrow: 0,
  },
  field: {
    alignSelf: 'stretch',
  },
  message: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  actions: {
    flexDirection: 'row',
    gap: tvSpacing.medium,
  },
});
