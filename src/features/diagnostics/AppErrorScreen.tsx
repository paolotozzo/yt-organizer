import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { colors } from '@/theme/colors';

import { reportError } from './errorReporting';
import { useTranslation } from 'react-i18next';

/**
 * Shown in place of the app when a screen throws while rendering, instead of a blank screen.
 * "Try again" renders the screens again; the error is reported once.
 */
export function AppErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  useEffect(() => {
    reportError(error, { area: 'render' });
  }, [error]);

  return (
    <View style={styles.screen}>
      <StatusView status="failed" errorMessage={t('common.renderFailure')} onRetry={retry} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
