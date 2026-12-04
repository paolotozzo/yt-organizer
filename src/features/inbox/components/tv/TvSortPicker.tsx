import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvDialog } from '@/components/tv/TvDialog';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { CHANNEL_SORT_ORDERS, type ChannelSortOrder } from '@/features/sorting/channelSorting';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** "Sorted by …" for the TV Home, with the same orders as the phone, picked in a dialog. */
export function TvSortPicker() {
  const { sortOrder, setSortOrder, sortProgress } = useChannelInbox();
  const [isDialogVisible, setIsDialogVisible] = useState(false);
  const selectedOption = CHANNEL_SORT_ORDERS.find((option) => option.value === sortOrder);

  function pickSortOrder(nextSortOrder: ChannelSortOrder) {
    setSortOrder(nextSortOrder);
    setIsDialogVisible(false);
  }

  return (
    <>
      <TvButton
        label={`Sorted by ${selectedOption?.label ?? ''}`}
        iconName="sort"
        isBusy={sortProgress.status !== 'idle'}
        onPress={() => setIsDialogVisible(true)}
      />

      <TvDialog
        isVisible={isDialogVisible}
        title="Sort channels"
        onClose={() => setIsDialogVisible(false)}
      >
        {CHANNEL_SORT_ORDERS.map((option) => (
          <SortOption
            key={option.value}
            label={option.label}
            description={option.description}
            isSelected={option.value === sortOrder}
            onPress={() => pickSortOrder(option.value)}
          />
        ))}
      </TvDialog>
    </>
  );
}

type SortOptionProps = {
  label: string;
  description: string;
  isSelected: boolean;
  onPress: () => void;
};

function SortOption({ label, description, isSelected, onPress }: SortOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${label}. ${description}`}
      hasTVPreferredFocus={isSelected}
      onPress={onPress}
      style={({ focused }) => [styles.option, focused && styles.focusedOption]}
    >
      {({ focused }) => (
        <>
          <Text
            style={[
              styles.optionLabel,
              isSelected && styles.selectedLabel,
              focused && styles.focusedText,
            ]}
          >
            {label}
          </Text>
          <Text style={[styles.optionDescription, focused && styles.focusedText]}>
            {description}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    gap: 2,
    paddingHorizontal: tvSpacing.medium,
    paddingVertical: tvSpacing.small + 2,
    borderRadius: 12,
  },
  focusedOption: {
    backgroundColor: tvFocus.borderColor,
  },
  optionLabel: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
  selectedLabel: {
    color: colors.accent,
  },
  optionDescription: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  focusedText: {
    color: colors.onAccent,
  },
});
