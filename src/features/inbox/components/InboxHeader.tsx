import { StyleSheet, Text, View } from 'react-native';

import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { DesktopPageHeader } from '@/features/layout/DesktopPageHeader';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type InboxHeaderProps = {
  /** A live summary under the title, e.g. how many channels have new uploads. */
  summary: string;
};

/** The Channels tab's title. The account menu is on Home. */
export function InboxHeader({ summary }: InboxHeaderProps) {
  const { t } = useTranslation();
  const { isDesktop } = useDesktopLayout();

  if (isDesktop) {
    return <DesktopPageHeader title={t('navigation.channels')} subtitle={summary} />;
  }

  return (
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">
        {t('navigation.channels')}
      </Text>
      <Text style={styles.summary}>{summary}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 2,
    paddingTop: spacing.small,
    paddingBottom: spacing.medium,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
  },
  summary: {
    color: colors.textSecondary,
    fontSize: 14,
  },
});
