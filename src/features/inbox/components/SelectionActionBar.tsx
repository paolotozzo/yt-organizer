import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type SelectionActionBarProps = {
  selectedCount: number;
  /** Opens the topics sheet for the selected channels. */
  onEditTopics: () => void;
  onClear: () => void;
  /** Shown inside a topic, to take the selected channels out of that topic only. */
  onRemoveFromFolder?: () => void;
};

/** Bottom bar shown while channels are selected. */
export function SelectionActionBar({
  selectedCount,
  onEditTopics,
  onClear,
  onRemoveFromFolder,
}: SelectionActionBarProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.bar}>
      <View style={styles.summary}>
        <IconButton iconName="close" accessibilityLabel={t('inbox.clearSelection')} onPress={onClear} />
        <Text style={styles.count}>{t('inbox.selectedCount', { count: selectedCount })}</Text>
      </View>
      <View style={styles.actions}>
        {onRemoveFromFolder ? (
          <PrimaryButton
            label={t('common.remove')}
            variant="outlined"
            onPress={onRemoveFromFolder}
            style={styles.button}
          />
        ) : null}
        <PrimaryButton label={t('inbox.topicsEllipsis')} onPress={onEditTopics} style={styles.button} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.small,
    paddingVertical: spacing.small,
    paddingHorizontal: spacing.small,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  count: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: spacing.medium,
  },
});
