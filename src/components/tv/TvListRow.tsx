import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';
import { tvControl, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** Every row is this tall, so a long list can place its rows without measuring them. */
export const TV_LIST_ROW_HEIGHT = tvControl.height + 4;

type TvListRowProps = {
  label: string;
  onPress: () => void;
  /** Shown before the label, e.g. a checkbox or an action's icon. */
  iconName?: IconName;
  /** Tints the icon with the accent, e.g. for a ticked checkbox. */
  isIconHighlighted?: boolean;
  /** Quiet text at the row's end, e.g. "14 channels". */
  detail?: string;
  /** A small dot after the label, e.g. for a topic with new uploads. */
  hasDot?: boolean;
  /** Bold label, for the row that creates something, such as New topic. */
  isProminent?: boolean;
  hasTVPreferredFocus?: boolean;
  accessibilityRole?: 'button' | 'checkbox' | 'radio';
  isChecked?: boolean;
};

/**
 * One full-width row of a TV list, moved through with Up and Down and chosen with OK: dim until
 * focused, then filled with the accent like the TV's buttons. Every list of topics or channels on
 * the TV uses it, so they all look and move the same way.
 */
export function TvListRow({
  label,
  onPress,
  iconName,
  isIconHighlighted = false,
  detail,
  hasDot = false,
  isProminent = false,
  hasTVPreferredFocus,
  accessibilityRole = 'button',
  isChecked,
}: TvListRowProps) {
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={isChecked === undefined ? undefined : { checked: isChecked }}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      style={({ focused }) => [styles.row, focused && styles.focusedRow]}
    >
      {({ focused }) => {
        const iconColor = focused
          ? colors.onAccent
          : isIconHighlighted
            ? colors.accent
            : colors.textSecondary;

        return (
          <>
            {iconName ? (
              <MaterialCommunityIcons name={iconName} size={ICON_SIZE} color={iconColor} />
            ) : null}
            <Text
              style={[
                styles.label,
                isProminent && styles.prominentLabel,
                focused && styles.onAccent,
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>
            {hasDot ? <View style={[styles.dot, focused && styles.focusedDot]} /> : null}
            <View style={styles.spacer} />
            {detail ? (
              <Text style={[styles.detail, focused && styles.onAccent]} numberOfLines={1}>
                {detail}
              </Text>
            ) : null}
          </>
        );
      }}
    </Pressable>
  );
}

type TvCheckRowProps = Omit<
  TvListRowProps,
  'iconName' | 'isIconHighlighted' | 'accessibilityRole' | 'isChecked' | 'isProminent'
> & {
  isChecked: boolean;
};

/** A list row with a checkbox, ticked or unticked with OK. */
export function TvCheckRow({ isChecked, ...rowProps }: TvCheckRowProps) {
  return (
    <TvListRow
      {...rowProps}
      iconName={isChecked ? 'checkbox-marked' : 'checkbox-blank-outline'}
      isIconHighlighted={isChecked}
      accessibilityRole="checkbox"
      isChecked={isChecked}
    />
  );
}

/** One choice of several, with a radio button; picked with OK. */
export function TvRadioRow({ isChecked, ...rowProps }: TvCheckRowProps) {
  return (
    <TvListRow
      {...rowProps}
      iconName={isChecked ? 'radiobox-marked' : 'radiobox-blank'}
      isIconHighlighted={isChecked}
      accessibilityRole="radio"
      isChecked={isChecked}
    />
  );
}

const ICON_SIZE = tvControl.iconSize + 4;
const DOT_SIZE = 6;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small + 4,
    height: TV_LIST_ROW_HEIGHT,
    paddingHorizontal: tvSpacing.medium,
    borderRadius: 12,
  },
  focusedRow: {
    backgroundColor: colors.accent,
  },
  label: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: tvControl.fontSize,
    fontWeight: '500',
  },
  prominentLabel: {
    fontWeight: '700',
  },
  onAccent: {
    color: colors.onAccent,
  },
  spacer: {
    flex: 1,
  },
  // Leaves room for the label beside a long detail.
  detail: {
    maxWidth: '60%',
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: colors.accent,
  },
  focusedDot: {
    backgroundColor: colors.onAccent,
  },
});
