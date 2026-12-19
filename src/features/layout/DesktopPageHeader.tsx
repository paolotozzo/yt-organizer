import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';

/** The space around a screen's content in the web app's desktop layout. */
export const DESKTOP_PAGE_PADDING = 32;

type DesktopPageHeaderProps = {
  title: string;
  subtitle?: string;
  /** Shown before the title, e.g. the app's logo on Home. */
  leading?: ReactNode;
  /** Buttons at the right end, e.g. "New topic". */
  children?: ReactNode;
};

/**
 * The title of a screen in the web app's desktop layout, with its actions at the right end,
 * where a desktop app has them.
 */
export function DesktopPageHeader({ title, subtitle, leading, children }: DesktopPageHeaderProps) {
  return (
    <View style={styles.header}>
      {leading}
      <View style={styles.titles}>
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

type RefreshButtonProps = {
  isRefreshing: boolean;
  onRefresh: () => void;
};

/** What pull to refresh is on a phone: a mouse cannot pull a list down. */
export function RefreshButton({ isRefreshing, onRefresh }: RefreshButtonProps) {
  const { t } = useTranslation();

  if (isRefreshing) {
    return (
      <View style={styles.refreshing} accessibilityLabel={t('common.loading')}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  return (
    <IconButton iconName="refresh" accessibilityLabel={t('common.refresh')} onPress={onRefresh} />
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
    marginBottom: spacing.large,
  },
  titles: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  // The same box as the button it stands in for, so nothing beside it moves.
  refreshing: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
