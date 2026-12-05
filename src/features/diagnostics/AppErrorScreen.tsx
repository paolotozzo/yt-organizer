import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { colors } from '@/theme/colors';

import { reportError } from './errorReporting';

const RENDER_FAILURE_MESSAGE =
  'Something went wrong on this screen. Try again, and if it keeps happening, restart VidBento.';

/**
 * Shown in place of the app when a screen throws while rendering, instead of a blank screen.
 * "Try again" renders the screens again; the error is reported once.
 */
export function AppErrorScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, { area: 'render' });
  }, [error]);

  return (
    <View style={styles.screen}>
      <StatusView status="failed" errorMessage={RENDER_FAILURE_MESSAGE} onRetry={retry} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
