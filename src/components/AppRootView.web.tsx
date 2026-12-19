import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

/**
 * The web version: a plain view. On the web Gesture Handler's root does nothing, and leaving it
 * out keeps Gesture Handler and Reanimated (about 900 KB) out of the web app.
 */
export function AppRootView({ children }: { children: ReactNode }) {
  return <View style={styles.root}>{children}</View>;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
