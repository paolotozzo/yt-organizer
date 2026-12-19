import { StyleSheet } from 'react-native';

import { Dropdown } from '@/components/Dropdown';
import { FilterPill } from '@/components/FilterPill';
import { FilterPillRow } from '@/components/FilterPillRow';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type BudgetPickerProps = {
  choicesMinutes: readonly number[];
  selectedMinutes: number;
  onSelect: (minutes: number) => void;
  /** Lengths that need Pro show a lock; selecting one opens the Pro screen instead. */
  isLocked?: (minutes: number) => boolean;
};

/**
 * How much time the user wants to spend today, as one sideways-scrolling row of pills; a
 * dropdown in the web app's desktop layout.
 */
export function BudgetPicker({
  choicesMinutes,
  selectedMinutes,
  onSelect,
  isLocked = () => false,
}: BudgetPickerProps) {
  const { t } = useTranslation();
  const { isDesktop } = useDesktopLayout();

  if (isDesktop) {
    return (
      <Dropdown
        options={choicesMinutes.map((minutes) => ({
          value: minutes,
          label: formatMinutes(minutes * 60),
          iconName: isLocked(minutes) ? 'lock-outline' : undefined,
        }))}
        selectedValue={selectedMinutes}
        onSelect={onSelect}
        accessibilityLabel={t('today.timeForToday')}
        caption={t('today.timeForToday')}
        iconName="clock-outline"
        menuMinWidth={200}
      />
    );
  }

  return (
    <FilterPillRow accessibilityLabel={t('today.timeForToday')} style={styles.bleedToCardEdges}>
      {choicesMinutes.map((minutes) => (
        <FilterPill
          key={minutes}
          label={formatMinutes(minutes * 60)}
          iconName={isLocked(minutes) ? 'lock-outline' : undefined}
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
