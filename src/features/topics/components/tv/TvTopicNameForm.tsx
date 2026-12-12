import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvTextField } from '@/components/tv/TvTextField';
import { FOLDER_NAME_FIELD, type FolderNameValidation } from '@/features/folders/folderLibrary';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvTopicNameFormProps = {
  /** The name to start from, when renaming. */
  initialName?: string;
  submitLabel: string;
  /** Creates or renames the topic, and says why a name was refused. */
  onSubmit: (proposedName: string) => FolderNameValidation;
  onCancel: () => void;
};

/**
 * Names a topic on the TV, inside a dialog, with the phone's rules (unique, not empty, not too
 * long). The field takes the focus, so the TV's keyboard opens at once.
 */
export function TvTopicNameForm({
  initialName = '',
  submitLabel,
  onSubmit,
  onCancel,
}: TvTopicNameFormProps) {
  const [proposedName, setProposedName] = useState(initialName);
  const [problem, setProblem] = useState<string | null>(null);

  function submit() {
    const result = onSubmit(proposedName);

    if (!result.isValid) {
      setProblem(result.problem);
    }
  }

  return (
    <>
      <TvTextField
        value={proposedName}
        onChangeText={(text) => {
          setProposedName(text);
          setProblem(null);
        }}
        onSubmitEditing={submit}
        placeholder={FOLDER_NAME_FIELD.placeholder}
        accessibilityLabel={FOLDER_NAME_FIELD.accessibilityLabel}
        maxLength={FOLDER_NAME_FIELD.maxLength}
        autoFocus
        style={styles.field}
      />
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <View style={styles.actions}>
        <TvButton label={submitLabel} iconName="check" onPress={submit} />
        <TvButton label="Cancel" onPress={onCancel} />
      </View>
    </>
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
