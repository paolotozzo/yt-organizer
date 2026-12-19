import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/colors';

import { useProAccess } from '../ProAccessProvider';

/**
 * Where Pro is sold, in plain text, on Android, Google TV and iPhone. Google Play lets an app
 * honour a purchase made elsewhere and mention where, but not link to it or urge people to buy
 * there, so this is neutral text with no button, link or price. (The web app's version,
 * ProPurchaseSection.web.tsx, sells it.)
 */
export function ProPurchaseSection({ fontSize = 15 }: { fontSize?: number }) {
  const { t } = useTranslation();
  const { config } = useProAccess();

  return (
    <View style={styles.section}>
      <Text style={[styles.text, { fontSize }]}>
        {t('pro.availableAt', { site: config.purchaseSiteLabel })}
      </Text>
      <Text style={[styles.text, styles.secondary, { fontSize }]}>{t('pro.availableAtDetail')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.small,
  },
  text: {
    color: colors.textPrimary,
    lineHeight: 22,
  },
  secondary: {
    color: colors.textSecondary,
  },
});
