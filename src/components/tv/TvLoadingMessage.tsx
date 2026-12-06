import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvLoadingMessageProps = {
  message: string;
  /** Lines the message up with the content it stands in for. */
  horizontalPadding: number;
};

/**
 * A spinner and a line in place of content still loading, or below a list loading its next
 * page. It sits where the content starts, top left, rather than in the middle of the area,
 * which may run off the screen (the channel browser's page beside its list).
 */
export function TvLoadingMessage({ message, horizontalPadding }: TvLoadingMessageProps) {
  return (
    <View style={[styles.row, { paddingHorizontal: horizontalPadding }]}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small + 4,
    paddingVertical: tvSpacing.screenVertical,
  },
  message: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
