import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme/colors';

import { useIsOffline } from './networkStatus';
import { useTranslation } from 'react-i18next';

/** A small notice over the top of the screen while the device has no internet connection. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const isOffline = useIsOffline();
  const { top } = useSafeAreaInsets();

  if (!isOffline) {
    return null;
  }

  return (
    <View pointerEvents="none" style={[styles.container, { top: top + spacing.small }]}>
      <Text accessibilityRole="alert" style={styles.label}>
        {t('common.offlineBanner')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  label: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
});
