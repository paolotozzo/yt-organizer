import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/**
 * The Google TV Home, a start page still to be designed. It has nothing to focus yet, so right
 * from its menu item keeps the focus in the menu.
 */
export function HomeScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Home</Text>
      <Text style={styles.message}>Coming soon. Your channels are in Channels.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingTop: tvSpacing.screenVertical,
    backgroundColor: colors.background,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  message: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
