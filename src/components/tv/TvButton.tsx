import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';
import { tvControl, tvFocus } from '@/theme/tvTheme';

type TvButtonProps = {
  label: string;
  onPress: () => void;
  iconName?: IconName;
  /** Takes focus when the screen opens. Give it to one item per screen. */
  hasTVPreferredFocus?: boolean;
  /** Shows a spinner in place of the icon, so the button keeps its size and nothing shifts. */
  isBusy?: boolean;
  style?: ViewStyle;
};

/** A button for the remote: dim until focused, then filled with the accent color. */
export function TvButton({
  label,
  onPress,
  iconName,
  hasTVPreferredFocus,
  isBusy = false,
  style,
}: TvButtonProps) {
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
            {iconName && isBusy ? (
              <View style={styles.icon}>
                <ActivityIndicator size="small" color={contentColor} />
              </View>
            ) : iconName ? (
              <MaterialCommunityIcons name={iconName} size={ICON_SIZE} color={contentColor} />
            ) : null}
            <Text style={[styles.label, { color: contentColor }]}>{label}</Text>
          </>
        );
      }}
    </Pressable>
  );
}

const ICON_SIZE = tvControl.iconSize;

const styles = StyleSheet.create({
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: tvControl.gap,
    height: tvControl.height,
    paddingHorizontal: tvControl.paddingHorizontal,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  focusedButton: {
    backgroundColor: colors.accent,
    transform: [{ scale: tvFocus.scale }],
  },
  label: {
    fontSize: tvControl.fontSize,
    fontWeight: tvControl.fontWeight,
  },
});
