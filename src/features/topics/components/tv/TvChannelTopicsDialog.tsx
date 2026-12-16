import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { TvDialog } from '@/components/tv/TvDialog';
import { TvCheckRow, TvListRow } from '@/components/tv/TvListRow';
import { TvNameForm } from '@/components/tv/TvNameForm';
import {
  FOLDER_NAME_FIELD,
  isChannelInFolder,
  type FolderMembershipChange,
} from '@/features/folders/folderLibrary';
import { countChannelsPerFolder, describeChannelCount } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { tvSpacing } from '@/theme/tvTheme';
import { useTranslation } from 'react-i18next';

type TvChannelTopicsDialogProps = {
  channelId: string;
  channelTitle: string;
  onClose: () => void;
};

/**
 * Picks the topics of one channel on the TV: New topic first, so a long list never hides it,
 * then one checkbox per topic. Each tick shows at once, and Back closes the dialog.
 * Mount it only while open, so it always starts on the list.
 *
 * The ticks are saved together when the list closes: saving the topics re-renders every screen
 * that shows them, which on a slow TV would hold up each tick and the next move down the list.
 */
export function TvChannelTopicsDialog({
  channelId,
  channelTitle,
  onClose,
}: TvChannelTopicsDialogProps) {
  const { t } = useTranslation();
  const [isNamingTopic, setIsNamingTopic] = useState(false);

  if (isNamingTopic) {
    return (
      <TvDialog isVisible title={t('topics.newTopic')} onClose={() => setIsNamingTopic(false)}>
        <NewTopicForChannel channelId={channelId} onDone={() => setIsNamingTopic(false)} />
      </TvDialog>
    );
  }

  return (
    <TvDialog isVisible title={t('channels.topicsFor', { channel: channelTitle })} onClose={onClose}>
      <ChannelTopicChecklist channelId={channelId} onNewTopic={() => setIsNamingTopic(true)} />
    </TvDialog>
  );
}

type ChannelTopicChecklistProps = {
  channelId: string;
  onNewTopic: () => void;
};

function ChannelTopicChecklist({ channelId, onNewTopic }: ChannelTopicChecklistProps) {
  const { t } = useTranslation();
  const { library, subscribedChannels, changeFolderMemberships } = useChannelInbox();
  const channelCountByFolderId = useMemo(
    () => countChannelsPerFolder(library, subscribedChannels),
    [library, subscribedChannels],
  );
  const { pendingChanges, toggleTopic } = usePendingTopicChanges(
    channelId,
    library,
    changeFolderMemberships,
  );

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
      <TvListRow
        label={t('topics.newTopic')}
        iconName="plus"
        isProminent
        hasTVPreferredFocus
        onPress={onNewTopic}
      />
      {library.folders.map((folder) => {
        const pendingChange = pendingChanges[folder.id];
        const isChecked = pendingChange
          ? pendingChange === 'add'
          : isChannelInFolder(library, channelId, folder.id);
        const savedCount = channelCountByFolderId.get(folder.id) ?? 0;
        const shownCount = savedCount + countDifference(pendingChange);

        return (
          <TopicCheckRow
            key={folder.id}
            folderId={folder.id}
            label={folder.name}
            isChecked={isChecked}
            detail={describeChannelCount(shownCount)}
            onToggle={toggleTopic}
          />
        );
      })}
    </ScrollView>
  );
}

/** A pending tick adds the channel to the topic's count, a pending untick takes it away. */
function countDifference(pendingChange: FolderMembershipChange | undefined): number {
  return pendingChange === 'add' ? 1 : pendingChange === 'remove' ? -1 : 0;
}

type ChangeFolderMemberships = ReturnType<typeof useChannelInbox>['changeFolderMemberships'];
type Library = ReturnType<typeof useChannelInbox>['library'];

/**
 * The ticks made since the list opened, by topic id, saved in one go when the list unmounts.
 * Ticking a topic back to how it was saved drops its change.
 */
function usePendingTopicChanges(
  channelId: string,
  library: Library,
  changeFolderMemberships: ChangeFolderMemberships,
) {
  const [pendingChanges, setPendingChanges] = useState<Record<string, FolderMembershipChange>>({});
  const latestRef = useRef({ pendingChanges, changeFolderMemberships, library });

  useEffect(() => {
    latestRef.current = { pendingChanges, changeFolderMemberships, library };
  });

  useEffect(
    () => () => {
      const latest = latestRef.current;

      if (Object.keys(latest.pendingChanges).length > 0) {
        latest.changeFolderMemberships([channelId], latest.pendingChanges);
      }
    },
    [channelId],
  );

  const toggleTopic = useCallback(
    (folderId: string) => {
      setPendingChanges((changes) => {
        const isSaved = isChannelInFolder(latestRef.current.library, channelId, folderId);
        const isChecked = changes[folderId] ? changes[folderId] === 'add' : isSaved;
        const { [folderId]: _droppedChange, ...otherChanges } = changes;

        return isChecked === isSaved
          ? { ...otherChanges, [folderId]: isChecked ? 'remove' : 'add' }
          : otherChanges;
      });
    },
    [channelId],
  );

  return { pendingChanges, toggleTopic };
}

type TopicCheckRowProps = {
  folderId: string;
  label: string;
  isChecked: boolean;
  detail: string;
  onToggle: (folderId: string) => void;
};

/** Re-renders only when its own tick or count changes, so a tick redraws one row. */
const TopicCheckRow = memo(function TopicCheckRow({
  folderId,
  onToggle,
  ...rowProps
}: TopicCheckRowProps) {
  const toggle = useCallback(() => onToggle(folderId), [folderId, onToggle]);
  return <TvCheckRow {...rowProps} onPress={toggle} />;
});

type NewTopicForChannelProps = {
  channelId: string;
  onDone: () => void;
};

/** Creates a topic with this channel already in it, then returns to the list. */
function NewTopicForChannel({ channelId, onDone }: NewTopicForChannelProps) {
  const { t } = useTranslation();
  const { createFolder, changeFolderMemberships } = useChannelInbox();

  return (
    <TvNameForm
      {...FOLDER_NAME_FIELD}
      submitLabel={t('common.create')}
      onSubmit={(proposedName) => {
        const result = createFolder(proposedName);

        if (result.isValid && result.folderId) {
          changeFolderMemberships([channelId], { [result.folderId]: 'add' });
          onDone();
        }

        return result;
      }}
      onCancel={onDone}
    />
  );
}

const styles = StyleSheet.create({
  /** Many topics scroll inside the dialog rather than push it off the screen. */
  list: {
    maxHeight: 340,
    flexGrow: 0,
  },
  listContent: {
    gap: tvSpacing.small / 2,
  },
});
