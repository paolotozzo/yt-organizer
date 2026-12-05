import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { FullScreenLoader } from '@/components/FullScreenLoader';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { SaveFailureAlert } from '@/features/userData/SaveFailureAlert';
import { colors, navigationTheme } from '@/theme/colors';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={navigationTheme}>
        <AuthProvider>
          <StatusBar style="light" />
          <SaveFailureAlert />
          <AuthenticatedNavigator />
        </AuthProvider>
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
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
