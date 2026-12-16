// Loads the translations before any screen renders.
import '@/i18n/i18n';

import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { FullScreenLoader } from '@/components/FullScreenLoader';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { reportUncaughtErrors } from '@/features/diagnostics/errorReporting';
import { RemoteFlagsProvider } from '@/features/flags/RemoteFlagsProvider';
import { OfflineBanner } from '@/features/network/OfflineBanner';
import { useSystemNetworkSignal } from '@/features/network/networkStatus';
import { SaveFailureAlert } from '@/features/userData/SaveFailureAlert';
import { runStartupCacheCleanup } from '@/features/youtube/startupCacheCleanup';
import { colors, navigationTheme } from '@/theme/colors';

reportUncaughtErrors();

/** Expo Router shows this in place of the app when a screen throws while rendering. */
export { AppErrorScreen as ErrorBoundary } from '@/features/diagnostics/AppErrorScreen';

export default function RootLayout() {
  // Cached YouTube data past 30 days is deleted at every start, whether anyone is signed in.
  useEffect(() => {
    runStartupCacheCleanup();
  }, []);
  useSystemNetworkSignal();

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={navigationTheme}>
        <RemoteFlagsProvider>
          <AuthProvider>
            <StatusBar style="light" />
            <SaveFailureAlert />
            <AuthenticatedNavigator />
          </AuthProvider>
        </RemoteFlagsProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Only the screens matching the auth state are reachable: signed-out users see the
 * sign-in screen, signed-in users see the app. Switching state redirects automatically.
 */
function AuthenticatedNavigator() {
  const { status } = useAuth();

  // Erasing an account's data unmounts its screens first, so none saves the data back.
  if (status === 'restoring' || status === 'erasingData') {
    return <FullScreenLoader />;
  }

  const isSignedIn = status === 'signedIn';

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={isSignedIn}>
          <Stack.Screen name="(inbox)" />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
      {isSignedIn ? <OfflineBanner /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
