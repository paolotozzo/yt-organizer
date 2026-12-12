import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { TvDialog } from '@/components/tv/TvDialog';
import { TvCheckRow, TvListRow } from '@/components/tv/TvListRow';
import { isChannelInFolder } from '@/features/folders/folderLibrary';
import { countChannelsPerFolder, describeChannelCount } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { TvTopicNameForm } from '@/features/topics/components/tv/TvTopicNameForm';
import { tvSpacing } from '@/theme/tvTheme';

type TvChannelTopicsDialogProps = {
  channelId: string;
  channelTitle: string;
  onClose: () => void;
};

/**
 * Picks the topics of one channel on the TV: New topic first, so a long list never hides it,
 * then one checkbox per topic. Each tick applies at once, and Back closes the dialog.
 * Mount it only while open, so it always starts on the list.
 */
export function TvChannelTopicsDialog({
  channelId,
  channelTitle,
  onClose,
}: TvChannelTopicsDialogProps) {
  const [isNamingTopic, setIsNamingTopic] = useState(false);

  if (isNamingTopic) {
    return (
      <TvDialog isVisible title="New topic" onClose={() => setIsNamingTopic(false)}>
        <NewTopicForChannel channelId={channelId} onDone={() => setIsNamingTopic(false)} />
      </TvDialog>
    );
  }

  return (
    <TvDialog isVisible title={`Topics for ${channelTitle}`} onClose={onClose}>
      <ChannelTopicChecklist channelId={channelId} onNewTopic={() => setIsNamingTopic(true)} />
    </TvDialog>
  );
}

type ChannelTopicChecklistProps = {
  channelId: string;
  onNewTopic: () => void;
};

function ChannelTopicChecklist({ channelId, onNewTopic }: ChannelTopicChecklistProps) {
  const { library, subscribedChannels, changeFolderMemberships } = useChannelInbox();
  const channelCountByFolderId = useMemo(
    () => countChannelsPerFolder(library, subscribedChannels),
    [library, subscribedChannels],
  );

  function toggleTopic(folderId: string) {
    const change = isChannelInFolder(library, channelId, folderId) ? 'remove' : 'add';
    changeFolderMemberships([channelId], { [folderId]: change });
  }

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
      <TvListRow
        label="New topic"
        iconName="plus"
        isProminent
        hasTVPreferredFocus
        onPress={onNewTopic}
      />
      {library.folders.map((folder) => (
        <TvCheckRow
          key={folder.id}
          label={folder.name}
          isChecked={isChannelInFolder(library, channelId, folder.id)}
          detail={describeChannelCount(channelCountByFolderId.get(folder.id) ?? 0)}
          onPress={() => toggleTopic(folder.id)}
        />
      ))}
    </ScrollView>
  );
}

type NewTopicForChannelProps = {
  channelId: string;
  onDone: () => void;
};

/** Creates a topic with this channel already in it, then returns to the list. */
function NewTopicForChannel({ channelId, onDone }: NewTopicForChannelProps) {
  const { createFolder, changeFolderMemberships } = useChannelInbox();

  return (
    <TvTopicNameForm
      submitLabel="Create"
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
