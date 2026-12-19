import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { useAuth } from '@/features/auth/AuthProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { ProFeatureList } from '../components/ProFeatureList';
import { ProPurchaseSection } from '../components/ProPurchaseSection';
import { useProAccess } from '../ProAccessProvider';
import { useProStatus } from '../useProStatus';

/**
 * VidBento Pro on Google TV: the plan, what Pro unlocks, and, in plain text, where it is sold.
 * On Free it stands in for the whole TV app (see ProGate.tv.tsx), with Sign out so another
 * account can be used.
 */
export function ProScreen() {
  const { t } = useTranslation();
  const status = useProStatus();
  const { signOut } = useAuth();
  const { access } = useProAccess();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.columns}>
        <View style={styles.column}>
          <Text style={styles.title} accessibilityRole="header">
            {t('pro.title')}
          </Text>
          <Text style={styles.heading}>{status.heading}</Text>
          <Text style={styles.detail}>
            {access.tier === 'free' ? t('pro.tvDetail') : status.detail}
          </Text>
          {status.canUpgrade ? <ProPurchaseSection fontSize={tvFontSizes.title} /> : null}
          <TvButton
            label={t('settings.signOut')}
            iconName="logout"
            onPress={signOut}
            hasTVPreferredFocus
            style={styles.signOut}
          />
        </View>
        <View style={styles.column}>
          <ProFeatureList fontSize={tvFontSizes.title} />
        </View>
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
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingVertical: tvSpacing.screenVertical,
  },
  columns: {
    flexDirection: 'row',
    gap: tvSpacing.large * 2,
  },
  column: {
    flex: 1,
    gap: tvSpacing.medium,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.display,
    fontWeight: '800',
  },
  heading: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '700',
  },
  detail: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
    lineHeight: 26,
  },
  signOut: {
    alignSelf: 'flex-start',
    marginTop: tvSpacing.medium,
  },
});
