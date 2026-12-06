import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { tvControl, tvFocus } from '@/theme/tvTheme';

type TvChipProps = {
  label: string;
  isSelected: boolean;
  onSelect: () => void;
  hasTVPreferredFocus?: boolean;
  /** Filters select as soon as they're focused; set false for choices with a cost, such as a new plan. */
  selectsOnFocus?: boolean;
};

/** A chip for the remote. By default it selects as soon as it's focused, like Google TV's own chips. */
export function TvChip({
  label,
  isSelected,
  onSelect,
  hasTVPreferredFocus,
  selectsOnFocus = true,
}: TvChipProps) {
  return (
    <Pressable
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
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    justifyContent: 'center',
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
});
