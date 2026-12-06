import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { colors } from '@/theme/colors';
import { tvControl, tvFocus } from '@/theme/tvTheme';

type TvChipProps = {
  label: string;
  isSelected: boolean;
  onSelect: () => void;
  hasTVPreferredFocus?: boolean;
  /** Filters select as soon as they're focused; set false for choices with a cost, such as a new plan. */
  selectsOnFocus?: boolean;
  /** A small dot after the label, e.g. for a topic with new uploads. */
  hasDot?: boolean;
  /** Called with the chip's view, e.g. to make it a focus destination. */
  viewRef?: React.Ref<TvFocusableView>;
};

/** A chip for the remote. By default it selects as soon as it's focused, like Google TV's own chips. */
export function TvChip({
  label,
  isSelected,
  onSelect,
  hasTVPreferredFocus,
  selectsOnFocus = true,
  hasDot = false,
  viewRef,
}: TvChipProps) {
  return (
    <Pressable
      ref={viewRef}
      accessibilityRole="tab"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={label}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={selectsOnFocus ? onSelect : undefined}
      onPress={onSelect}
      style={({ focused }) => [
        styles.chip,
        isSelected && styles.selectedChip,
        focused && styles.focusedChip,
      ]}
    >
      {({ focused }) => (
        <>
          <Text
            style={[
              styles.label,
              isSelected && styles.selectedLabel,
              focused && styles.focusedLabel,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {hasDot ? <View style={[styles.dot, focused && styles.focusedDot]} /> : null}
        </>
      )}
    </Pressable>
  );
}

const DOT_SIZE = 6;

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DOT_SIZE,
    height: tvControl.height,
    paddingHorizontal: tvControl.paddingHorizontal,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  selectedChip: {
    backgroundColor: colors.selectionBackground,
  },
  focusedChip: {
    backgroundColor: colors.accent,
    transform: [{ scale: tvFocus.scale }],
  },
  label: {
    color: colors.textSecondary,
    fontSize: tvControl.fontSize,
    fontWeight: tvControl.fontWeight,
  },
  selectedLabel: {
    color: colors.accent,
  },
  focusedLabel: {
    color: colors.onAccent,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: colors.accent,
  },
  focusedDot: {
    backgroundColor: colors.onAccent,
  },
});
