import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/colors';

import { PRO_FEATURES } from '../useProStatus';

/** What Pro unlocks, then what stays free in every plan. */
export function ProFeatureList({ fontSize = 16 }: { fontSize?: number }) {
  const { t } = useTranslation();
  const iconSize = Math.round(fontSize * 1.4);

  return (
    <View style={styles.list}>
      <Text style={[styles.heading, { fontSize: fontSize + 2 }]} accessibilityRole="header">
        {t('pro.featuresTitle')}
      </Text>
      {PRO_FEATURES.map(({ iconName, key }) => (
        <View key={key} style={styles.row}>
          <MaterialCommunityIcons name={iconName} size={iconSize} color={colors.accent} />
          <Text style={[styles.feature, { fontSize }]}>{t(`pro.features.${key}`)}</Text>
        </View>
      ))}
      <Text style={[styles.heading, styles.freeHeading, { fontSize: fontSize + 2 }]}>
        {t('pro.freeTitle')}
      </Text>
      <View style={styles.row}>
        <MaterialCommunityIcons name="play-circle-outline" size={iconSize} color={colors.textSecondary} />
        <Text style={[styles.feature, styles.freeFeature, { fontSize }]}>{t('pro.freeIncludes')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.small,
  },
  heading: {
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.extraSmall,
  },
  freeHeading: {
    marginTop: spacing.medium,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 36,
  },
  feature: {
    flex: 1,
    color: colors.textPrimary,
  },
  freeFeature: {
    color: colors.textSecondary,
  },
});
