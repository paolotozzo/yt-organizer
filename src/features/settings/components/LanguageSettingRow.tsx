import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import type { LanguagePreference } from '@/i18n/languagePreference';
import { useLanguageSetting } from '@/i18n/useLanguageSetting';
import { colors, spacing } from '@/theme/colors';

import { RowChevron } from './RowChevron';
import { SettingsRow } from './SettingsRow';

/** The app language row of Settings, which opens a sheet with the device language and each one. */
export function LanguageSettingRow() {
  const { t } = useTranslation();
  const { preference, options, selected, setPreference } = useLanguageSetting();
  const [isSheetVisible, setIsSheetVisible] = useState(false);

  function pick(nextPreference: LanguagePreference) {
    setPreference(nextPreference);
    setIsSheetVisible(false);
  }

  return (
    <>
      <SettingsRow
        iconName="translate"
        label={t('settings.language.label')}
        detail={selected.label}
        onPress={() => setIsSheetVisible(true)}
        trailing={<RowChevron />}
      />
      <BottomSheet
        isVisible={isSheetVisible}
        title={t('settings.language.title')}
        onClose={() => setIsSheetVisible(false)}
      >
        <View style={styles.options}>
          {options.map((option) => {
            const isSelected = option.value === preference;

            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                onPress={() => pick(option.value)}
                style={({ pressed }) => [styles.option, pressed && styles.pressedOption]}
              >
                <MaterialCommunityIcons
                  name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
                  size={22}
                  color={isSelected ? colors.accent : colors.textSecondary}
                />
                <Text style={styles.optionLabel}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: spacing.extraSmall,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
    paddingHorizontal: spacing.medium,
    borderRadius: 12,
  },
  pressedOption: {
    backgroundColor: colors.surfaceBorder,
  },
  optionLabel: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
});
