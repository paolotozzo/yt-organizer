import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { PillButton } from '@/components/PillButton';
import { colors, spacing } from '@/theme/colors';

import { openProScreen } from '../openProScreen';
import { useTrialNotice } from '../useTrialNotice';

/**
 * At the top of Home as the trial runs out and once when it is over: what changes, that nothing
 * is deleted, and the way to Pro.
 */
export function TrialNoticeBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const { notice, close } = useTrialNotice();

  if (!notice) {
    return null;
  }

  return (
    <View style={[styles.banner, style]}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="timer-sand" size={20} color={colors.accent} />
        <Text style={styles.title} accessibilityRole="header">
          {t(`pro.trialNotice.${notice}.title`)}
        </Text>
        <IconButton iconName="close" accessibilityLabel={t('common.close')} onPress={close} />
      </View>
      <Text style={styles.detail}>{t(`pro.trialNotice.${notice}.detail`)}</Text>
      <View style={styles.actions}>
        <PillButton iconName="star-four-points-outline" label={t('pro.seePro')} onPress={openProScreen} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  header: {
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
  detail: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
  },
});
