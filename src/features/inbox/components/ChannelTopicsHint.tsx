import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';
import { Trans, useTranslation } from 'react-i18next';

type ChannelTopicsHintProps = {
  onDismiss: () => void;
};

/**
 * A one-time tip at the top of Channels on how to put channels into topics, shown until the
 * user taps "Got it" or selects a channel. The long press is invisible without it.
 */
export function ChannelTopicsHint({ onDismiss }: ChannelTopicsHintProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.titleRow}>
        <MaterialCommunityIcons name="lightbulb-on-outline" size={20} color={colors.accent} />
        <Text style={styles.title}>{t('inbox.topicsHint.title')}</Text>
      </View>
      <Text style={styles.body}>
        <Trans
          i18nKey="inbox.topicsHint.select"
          components={{ bold: <Text style={styles.emphasis} /> }}
        />
      </Text>
      <Text style={styles.body}>
        <Trans
          i18nKey="inbox.topicsHint.plus"
          components={{ bold: <Text style={styles.emphasis} /> }}
        />
      </Text>
      <PrimaryButton label={t('common.gotIt')} variant="outlined" onPress={onDismiss} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  title: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  emphasis: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  button: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingHorizontal: spacing.large,
  },
});
