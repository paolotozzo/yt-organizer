import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { tvControl, tvFocus } from '@/theme/tvTheme';

const ICON_SIZE = tvControl.iconSize + 4;

type TvToggleChipProps = {
  label: string;
  isOn: boolean;
  onToggle: (isOn: boolean) => void;
};

/**
 * An on/off chip for the remote, such as Hide Shorts. A switch icon and an accent outline show
 * at a glance whether it is on, focused or not. It only flips when pressed, never on focus,
 * so moving past it with the remote leaves it as it was.
 */
export function TvToggleChip({ label, isOn, onToggle }: TvToggleChipProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={label}
      onPress={() => onToggle(!isOn)}
      style={({ focused }) => [styles.chip, isOn && styles.onChip, focused && styles.focusedChip]}
    >
      {({ focused }) => {
        const contentColor = focused
          ? colors.onAccent
          : isOn
            ? colors.accent
            : colors.textSecondary;

        return (
          <>
            <MaterialCommunityIcons
              name={isOn ? 'toggle-switch' : 'toggle-switch-off-outline'}
              size={ICON_SIZE}
              color={contentColor}
            />
            <Text style={[styles.label, { color: contentColor }]} numberOfLines={1}>
              {label}
            </Text>
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvControl.gap,
    height: tvControl.height,
    paddingHorizontal: tvControl.paddingHorizontal,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  onChip: {
    borderColor: colors.accent,
    backgroundColor: colors.selectionBackground,
  },
  focusedChip: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
    transform: [{ scale: tvFocus.scale }],
  },
  label: {
    fontSize: tvControl.fontSize,
    fontWeight: tvControl.fontWeight,
  },
});
