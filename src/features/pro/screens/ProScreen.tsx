import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { useDesktopReadingPadding } from '@/features/layout/useDesktopReadingPadding';
import { colors, spacing } from '@/theme/colors';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';

import { ProFeatureList } from '../components/ProFeatureList';
import { ProPurchaseSection } from '../components/ProPurchaseSection';
import { useProStatus } from '../useProStatus';
import { useWideProLayout } from '../useWideProLayout';
import { ProDesktopView } from './ProDesktopView';

/**
 * VidBento Pro on phones and the web: the account's plan, what Pro unlocks and what stays free,
 * then the purchase section, which on the web sells Pro and elsewhere says where it is sold.
 * A wide browser window gets its own two-column page.
 */
export function ProScreen() {
  return useWideProLayout() ? <ProDesktopView /> : <ProPhoneView />;
}

function ProPhoneView() {
  const { t } = useTranslation();
  const status = useProStatus();
  const readingPadding = useDesktopReadingPadding();
  const contentBottomPadding = useNavigationBarClearance(spacing.extraLarge);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={readingPadding}>
        <ScreenTopBar title={t('pro.title')} />
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: contentBottomPadding },
          readingPadding,
        ]}
      >
        <View style={styles.statusCard}>
          <Text style={styles.heading} accessibilityRole="header">
            {status.heading}
          </Text>
          <Text style={styles.detail}>{status.detail}</Text>
        </View>
        <ProFeatureList />
        {status.canUpgrade ? <ProPurchaseSection /> : null}
      </ScrollView>
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: spacing.large,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.small,
  },
  statusCard: {
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  heading: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  detail: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 21,
  },
});
