import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFontSizes } from '@/theme/tvTheme';

/** A TV screen's title with an optional quiet line under it. */
export function TvScreenHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
