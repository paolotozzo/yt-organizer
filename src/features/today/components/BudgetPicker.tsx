import { StyleSheet } from 'react-native';

import { FilterPill } from '@/components/FilterPill';
import { FilterPillRow } from '@/components/FilterPillRow';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type BudgetPickerProps = {
  choicesMinutes: readonly number[];
  selectedMinutes: number;
  onSelect: (minutes: number) => void;
};

/** How much time the user wants to spend today, as one sideways-scrolling row of pills. */
export function BudgetPicker({ choicesMinutes, selectedMinutes, onSelect }: BudgetPickerProps) {
  const { t } = useTranslation();
  return (
    <FilterPillRow accessibilityLabel={t('today.timeForToday')} style={styles.bleedToCardEdges}>
      {choicesMinutes.map((minutes) => (
        <FilterPill
          key={minutes}
          label={formatMinutes(minutes * 60)}
          isSelected={minutes === selectedMinutes}
          onPress={() => onSelect(minutes)}
        />
      ))}
    </FilterPillRow>
  );
}

const styles = StyleSheet.create({
  // The picker sits in a card padded by spacing.medium: scroll under that padding so pills
  // slide out at the card's edge instead of being cut off inside it.
  bleedToCardEdges: {
    marginHorizontal: -spacing.medium,
  },
});
