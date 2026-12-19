import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';

import { openProScreen } from '../openProScreen';

type ProLimitNoticeProps = {
  /** Why the action needs Pro, e.g. "The Free plan keeps 2 topics." */
  message: string;
  /** Called before the Pro screen opens, e.g. to close the sheet showing the notice. */
  onOpenPro?: () => void;
};

/** Shown in place of an action that the Free plan doesn't include. */
export function ProLimitNotice({ message, onOpenPro }: ProLimitNoticeProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.notice}>
      <View style={styles.messageRow}>
        <MaterialCommunityIcons name="lock-outline" size={20} color={colors.accent} />
        <Text style={styles.message}>{message}</Text>
      </View>
      <PrimaryButton
        label={t('pro.seePro')}
        onPress={() => {
          onOpenPro?.();
          openProScreen();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    gap: spacing.medium,
    paddingVertical: spacing.small,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.small,
  },
  message: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 21,
  },
});
