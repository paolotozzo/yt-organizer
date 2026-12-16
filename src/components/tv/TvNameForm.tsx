import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { NameFormProps } from '@/components/NameForm';
import { TvButton } from '@/components/tv/TvButton';
import { TvTextField } from '@/components/tv/TvTextField';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useTranslation } from 'react-i18next';

/**
 * The phone's NameForm for the remote: names or renames a topic or a list, inside a dialog or a
 * panel. The field takes the focus, so the TV's keyboard opens at once.
 */
export function TvNameForm({
  initialName = '',
  submitLabel,
  placeholder,
  accessibilityLabel,
  maxLength,
  onSubmit,
  onCancel,
}: NameFormProps) {
  const { t } = useTranslation();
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
        placeholder={placeholder}
        accessibilityLabel={accessibilityLabel}
        maxLength={maxLength}
        autoFocus
        style={styles.field}
      />
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <View style={styles.actions}>
        <TvButton label={submitLabel} iconName="check" onPress={submit} />
        <TvButton label={t('common.cancel')} onPress={onCancel} />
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
