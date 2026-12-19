import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';

import { ProPurchaseSection } from '../components/ProPurchaseSection';
import { PRO_FEATURES, useProStatus } from '../useProStatus';

const PAGE_MAX_WIDTH = 1000;

/**
 * VidBento Pro in a wide browser window: the plan and the purchase on the left, the features as
 * cards on the right, and what stays free in a quiet line below.
 */
export function ProDesktopView() {
  const { t } = useTranslation();
  const status = useProStatus();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.page}>
        <IconButton
          iconName="arrow-left"
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
          style={styles.backButton}
        />
        <View style={styles.columns}>
          <View style={styles.planColumn}>
            <Text style={styles.title} accessibilityRole="header">
              {t('pro.title')}
            </Text>
            <View style={styles.status}>
              <Text style={styles.statusHeading}>{status.heading}</Text>
              <Text style={styles.statusDetail}>{status.detail}</Text>
            </View>
            {status.canUpgrade ? <ProPurchaseSection /> : null}
          </View>
          <View style={styles.featureColumn}>
            <Text style={styles.featuresHeading} accessibilityRole="header">
              {t('pro.featuresTitle')}
            </Text>
            <View style={styles.cards}>
              {PRO_FEATURES.map(({ iconName, key }) => (
                <View key={key} style={styles.card}>
                  <MaterialCommunityIcons name={iconName} size={26} color={colors.accent} />
                  <Text style={styles.cardTitle}>{t(`pro.featureCards.${key}.title`)}</Text>
                  <Text style={styles.cardDetail}>{t(`pro.featureCards.${key}.detail`)}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        <Text style={styles.alwaysFree}>{t('pro.alwaysFree')}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    padding: spacing.large,
    paddingBottom: spacing.extraLarge,
  },
  page: {
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH,
    gap: spacing.large,
  },
  // Pulled out by its own padding, so the arrow lines up with the title below it.
  backButton: {
    alignSelf: 'flex-start',
    marginLeft: -spacing.small,
  },
  columns: {
    flexDirection: 'row',
    gap: spacing.extraLarge,
  },
  planColumn: {
    flex: 2,
    gap: spacing.large,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 40,
    fontWeight: '800',
    lineHeight: 46,
  },
  status: {
    gap: spacing.small,
  },
  statusHeading: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  statusDetail: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  featureColumn: {
    flex: 3,
    gap: spacing.medium,
  },
  // As tall as the title, so the cards start level with the plan's status.
  featuresHeading: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 46,
  },
  cards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  // Two cards a row: each takes at least 40%, which leaves no room for a third.
  card: {
    flexGrow: 1,
    flexBasis: '40%',
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  cardDetail: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  alwaysFree: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
});
