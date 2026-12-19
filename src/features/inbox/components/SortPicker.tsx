import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Dropdown } from '@/components/Dropdown';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { CHANNEL_SORT_ORDERS, type ChannelSortOrder } from '@/features/sorting/channelSorting';
import type { SortProgress } from '@/features/sorting/useChannelSorting';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { colors, spacing } from '@/theme/colors';
import { Trans, useTranslation } from 'react-i18next';

/**
 * "Sorted by …" control for the channel lists, with the progress of loading the data that
 * order needs. The choice applies to every list and is remembered.
 */
export function SortPicker() {
  const { t } = useTranslation();
  const { sortOrder, setSortOrder, sortProgress, sortErrorMessage } = useChannelInbox();
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const { isDesktop } = useDesktopLayout();
  const selectedOption = CHANNEL_SORT_ORDERS.find((option) => option.value === sortOrder);

  function pickSortOrder(nextSortOrder: ChannelSortOrder) {
    setSortOrder(nextSortOrder);
    setIsSheetVisible(false);
  }

  // The web app's desktop layout: a dropdown under the button instead of a sheet.
  if (isDesktop) {
    return (
      <View style={styles.container}>
        <Dropdown
          options={CHANNEL_SORT_ORDERS}
          selectedValue={sortOrder}
          onSelect={setSortOrder}
          accessibilityLabel={t('inbox.sort.title')}
          caption={t('inbox.sort.caption')}
          iconName="sort"
          size="compact"
          menuMinWidth={320}
          trailing={<SortProgressIndicator progress={sortProgress} />}
          style={styles.dropdown}
        />
        {sortErrorMessage ? <Text style={styles.errorMessage}>{sortErrorMessage}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('inbox.sort.label', { order: selectedOption?.label })}
        onPress={() => setIsSheetVisible(true)}
        hitSlop={8}
        style={styles.trigger}
      >
        <MaterialCommunityIcons name="sort" size={18} color={colors.textSecondary} />
        <Text style={styles.triggerLabel}>
          <Trans
            i18nKey="inbox.sort.sortedBy"
            values={{ order: selectedOption?.label }}
            components={{ value: <Text style={styles.triggerValue} /> }}
          />
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color={colors.textSecondary} />
        <SortProgressIndicator progress={sortProgress} />
      </Pressable>
      {sortErrorMessage ? <Text style={styles.errorMessage}>{sortErrorMessage}</Text> : null}

      <BottomSheet
        isVisible={isSheetVisible}
        title={t('inbox.sort.title')}
        onClose={() => setIsSheetVisible(false)}
      >
        <View style={styles.options}>
          {CHANNEL_SORT_ORDERS.map((option) => (
            <SortOption
              key={option.value}
              label={option.label}
              description={option.description}
              isSelected={option.value === sortOrder}
              onPress={() => pickSortOrder(option.value)}
            />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

function SortProgressIndicator({ progress }: { progress: SortProgress }) {
  if (progress.status === 'idle') {
    return null;
  }

  return (
    <View style={styles.progress}>
      <ActivityIndicator size="small" color={colors.accent} />
      {progress.status === 'checkingUploads' ? (
        <Text style={styles.progressText}>
          {progress.checkedCount}/{progress.totalCount}
        </Text>
      ) : null}
    </View>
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
      accessibilityLabel={label}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && styles.pressedOption]}
    >
      <MaterialCommunityIcons
        name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
        size={22}
        color={isSelected ? colors.accent : colors.textSecondary}
      />
      <View style={styles.optionTexts}>
        <Text style={styles.optionLabel}>{label}</Text>
        <Text style={styles.optionDescription}>{description}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.extraSmall,
  },
  dropdown: {
    alignSelf: 'flex-start',
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
    alignSelf: 'flex-start',
    minHeight: 32,
  },
  triggerLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  triggerValue: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
    marginLeft: spacing.small,
  },
  progressText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  errorMessage: {
    color: colors.warning,
    fontSize: 12,
  },
  options: {
    gap: spacing.extraSmall,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 60,
    paddingHorizontal: spacing.medium,
    borderRadius: 12,
  },
  pressedOption: {
    backgroundColor: colors.surfaceBorder,
  },
  optionTexts: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  optionDescription: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
