import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View, type AccessibilityRole } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { COMING_SOON_LABEL } from '../../settingsLinks';

type TvSettingsRowProps = {
  iconName: IconName;
  label: string;
  /** Shown at the right edge: a current value such as "On", or a web address to visit. */
  value?: string;
  /** Takes focus when the screen opens. Give it to one row per screen. */
  hasTVPreferredFocus?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: { checked?: boolean };
  /**
   * Rows without an action only show information, and the remote skips them, as it does rows
   * listed as coming soon.
   */
  onPress?: () => void;
  isComingSoon?: boolean;
};

const ICON_SIZE = 20;

/** One line of the TV Settings screen: dim until focused, then filled with the accent color. */
export function TvSettingsRow({
  iconName,
  label,
  value,
  hasTVPreferredFocus,
  accessibilityRole,
  accessibilityState,
  onPress,
  isComingSoon = false,
}: TvSettingsRowProps) {
  const isFocusable = Boolean(onPress) && !isComingSoon;
  const trailingText = isComingSoon ? COMING_SOON_LABEL : value;

  return (
    <Pressable
      accessibilityRole={accessibilityRole ?? (isFocusable ? 'button' : 'text')}
      accessibilityLabel={trailingText ? `${label}, ${trailingText}` : label}
      accessibilityState={accessibilityState}
      focusable={isFocusable}
      disabled={!isFocusable}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      style={({ focused }) => [
        styles.row,
        !isFocusable && styles.staticRow,
        focused && styles.focusedRow,
      ]}
    >
      {({ focused }) => {
        const contentColor = focused ? colors.onAccent : colors.textPrimary;
        const secondaryColor = focused ? colors.onAccent : colors.textSecondary;

        return (
          <>
            <View style={[styles.labelGroup, isComingSoon && styles.comingSoonLabelGroup]}>
              <MaterialCommunityIcons name={iconName} size={ICON_SIZE} color={contentColor} />
              <Text style={[styles.label, { color: contentColor }]} numberOfLines={1}>
                {label}
              </Text>
            </View>
            {trailingText ? (
              <Text style={[styles.value, { color: secondaryColor }]} numberOfLines={1}>
                {trailingText}
              </Text>
            ) : null}
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    paddingHorizontal: tvSpacing.medium,
    paddingVertical: tvSpacing.small + 2,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  staticRow: {
    backgroundColor: 'transparent',
  },
  focusedRow: {
    backgroundColor: colors.accent,
    transform: [{ scale: tvFocus.scale }],
  },
  labelGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small + 4,
  },
  comingSoonLabelGroup: {
    opacity: 0.5,
  },
  label: {
    flexShrink: 1,
    fontSize: tvFontSizes.body + 1,
    fontWeight: '700',
  },
  value: {
    fontSize: tvFontSizes.body,
    fontWeight: '600',
  },
});
