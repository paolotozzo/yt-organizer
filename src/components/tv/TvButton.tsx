import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvButtonProps = {
  label: string;
  onPress: () => void;
  iconName?: IconName;
  /** Takes focus when the screen opens. Give it to one item per screen. */
  hasTVPreferredFocus?: boolean;
  style?: ViewStyle;
};

/** A button for the remote: dim until focused, then filled with the accent color. */
export function TvButton({ label, onPress, iconName, hasTVPreferredFocus, style }: TvButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      style={({ focused }) => [styles.button, focused && styles.focusedButton, style]}
    >
      {({ focused }) => {
        const contentColor = focused ? colors.onAccent : colors.textPrimary;

        return (
          <>
            {iconName ? (
              <MaterialCommunityIcons name={iconName} size={20} color={contentColor} />
            ) : null}
            <Text style={[styles.label, { color: contentColor }]}>{label}</Text>
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.large,
    paddingVertical: tvSpacing.small + 2,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  focusedButton: {
    backgroundColor: colors.accent,
    transform: [{ scale: tvFocus.scale }],
  },
  label: {
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
});
