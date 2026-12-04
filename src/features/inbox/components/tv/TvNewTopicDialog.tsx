import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvDialog } from '@/components/tv/TvDialog';
import { TvTextField } from '@/components/tv/TvTextField';
import { FOLDER_NAME_FIELD } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvNewTopicDialogProps = {
  isVisible: boolean;
  onClose: () => void;
  /** Called with the new topic, e.g. to show it. */
  onCreated: (folderId: string) => void;
};

/** Names a new topic on TV, with the phone's rules (unique, not empty, not too long). */
export function TvNewTopicDialog({ isVisible, onClose, onCreated }: TvNewTopicDialogProps) {
  const { createFolder } = useChannelInbox();
  const [proposedName, setProposedName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function close() {
    setProposedName('');
    setProblem(null);
    onClose();
  }

  function create() {
    const result = createFolder(proposedName);

    if (!result.isValid) {
      setProblem(result.problem);
      return;
    }

    close();
    if (result.folderId) {
      onCreated(result.folderId);
    }
  }

  return (
    <TvDialog isVisible={isVisible} title="New topic" onClose={close}>
      <TvTextField
        value={proposedName}
        onChangeText={(text) => {
          setProposedName(text);
          setProblem(null);
        }}
        onSubmitEditing={create}
        placeholder={FOLDER_NAME_FIELD.placeholder}
        accessibilityLabel="Topic name"
        maxLength={FOLDER_NAME_FIELD.maxLength}
        autoFocus
        style={styles.field}
      />
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <View style={styles.actions}>
        <TvButton label="Create" iconName="folder-plus" onPress={create} />
        <TvButton label="Cancel" onPress={close} />
      </View>
    </TvDialog>
  );
}

const styles = StyleSheet.create({
  field: {
    alignSelf: 'stretch',
  },
  problem: {
    color: colors.danger,
    fontSize: tvFontSizes.body,
  },
  actions: {
    flexDirection: 'row',
    gap: tvSpacing.medium,
  },
});
