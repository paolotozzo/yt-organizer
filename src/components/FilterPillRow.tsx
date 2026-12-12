import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { spacing } from '@/theme/colors';

type FilterPillRowProps = {
  children: ReactNode;
  accessibilityLabel?: string;
  /** Extra layout for the scrolling content, e.g. room for a button fixed over its right edge. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Wrapper layout, e.g. a negative margin so the row scrolls out to its card's edges. */
  style?: StyleProp<ViewStyle>;
};

/** A single row of FilterPills that scrolls sideways instead of wrapping onto more lines. */
export function FilterPillRow({
  children,
  accessibilityLabel,
  contentContainerStyle,
  style,
}: FilterPillRowProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={style}
      contentContainerStyle={[styles.row, contentContainerStyle]}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.small,
    paddingHorizontal: spacing.medium,
  },
});
