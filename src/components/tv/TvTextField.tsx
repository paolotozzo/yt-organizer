import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';
import { tvControl, tvFocus } from '@/theme/tvTheme';

type TvTextFieldProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  iconName?: IconName;
  maxLength?: number;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * A text field for the remote: outlined in the accent color when focused; select opens the TV's
 * keyboard (whose own microphone key, where it has one, types by voice).
 */
export function TvTextField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  iconName,
  maxLength,
  autoFocus,
  onSubmitEditing,
  style,
}: TvTextFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.field, isFocused && styles.focusedField, style]}>
      {iconName ? (
        <MaterialCommunityIcons
          name={iconName}
          size={tvControl.iconSize}
          color={colors.textSecondary}
        />
      ) : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        maxLength={maxLength}
        autoFocus={autoFocus}
        autoCorrect={false}
        selectionColor={colors.accent}
        accessibilityLabel={accessibilityLabel}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvControl.gap,
    height: tvControl.height,
    paddingHorizontal: tvControl.paddingHorizontal,
    borderRadius: 999,
    borderWidth: tvFocus.borderWidth,
    borderColor: 'transparent',
    backgroundColor: colors.background,
  },
  focusedField: {
    borderColor: tvFocus.borderColor,
  },
  input: {
    flex: 1,
    paddingVertical: 0,
    color: colors.textPrimary,
    fontSize: tvControl.fontSize,
  },
});
