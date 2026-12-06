import { StyleSheet, View } from 'react-native';

import { FilterPill } from '@/components/FilterPill';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { spacing } from '@/theme/colors';

type BudgetPickerProps = {
  choicesMinutes: readonly number[];
  selectedMinutes: number;
  onSelect: (minutes: number) => void;
};

/** How much time the user wants to spend today, as a row of pills. */
export function BudgetPicker({ choicesMinutes, selectedMinutes, onSelect }: BudgetPickerProps) {
  return (
    <View style={styles.row} accessibilityRole="tablist" accessibilityLabel="Time for today">
      {choicesMinutes.map((minutes) => (
        <FilterPill
          key={minutes}
          label={formatMinutes(minutes * 60)}
          isSelected={minutes === selectedMinutes}
          onPress={() => onSelect(minutes)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.small,
  },
});
