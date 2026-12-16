import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type AccessibilityRole } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';

import { i18n } from '@/i18n/i18n';

type SettingsRowTone = 'default' | 'danger';

type SettingsRowProps = {
  iconName: IconName;
  label: string;
  /** A second line, e.g. what the option does or its current value. */
  detail?: string;
  tone?: SettingsRowTone;
  /** Shown at the right edge, e.g. a switch or a chevron. */
  trailing?: ReactNode;
  /** Listed but not available yet: dimmed, not tappable, marked as coming soon. */
  isComingSoon?: boolean;
  isDisabled?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: { checked?: boolean };
  /** Rows without an action, such as the app version, only show information. */
  onPress?: () => void;
};

const TONE_COLORS: Record<SettingsRowTone, string> = {
  default: colors.textPrimary,
  danger: colors.danger,
};

/** One line of the Settings screen: an icon, a label with an optional detail, and an action. */
export function SettingsRow({
  iconName,
  label,
  detail,
  tone = 'default',
  trailing,
  isComingSoon = false,
  isDisabled = false,
  accessibilityRole,
  accessibilityState,
  onPress,
}: SettingsRowProps) {
  const isInactive = isComingSoon || isDisabled;
  const contentColor = TONE_COLORS[tone];

  return (
    <Pressable
      accessibilityRole={accessibilityRole ?? (onPress ? 'button' : 'text')}
      accessibilityLabel={isComingSoon ? `${label}, ${i18n.t('settings.comingSoon')}` : label}
      accessibilityHint={detail}
      accessibilityState={{ ...accessibilityState, disabled: isInactive }}
      disabled={isInactive || !onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <View style={[styles.content, isInactive && styles.inactiveContent]}>
        <MaterialCommunityIcons name={iconName} size={22} color={contentColor} />
        <View style={styles.texts}>
          <Text style={[styles.label, { color: contentColor }]}>{label}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
      </View>
      {isComingSoon ? <Text style={styles.comingSoon}>{i18n.t('settings.comingSoon')}</Text> : trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    minHeight: 56,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
  },
  pressedRow: {
    backgroundColor: colors.surfaceBorder,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  inactiveContent: {
    opacity: 0.5,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
  },
  detail: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  comingSoon: {
    paddingHorizontal: spacing.small,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    color: colors.textSecondary,
    backgroundColor: colors.surfaceBorder,
    fontSize: 12,
    fontWeight: '600',
  },
});
