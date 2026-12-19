import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/colors';
import { i18n } from '@/i18n/i18n';

type SaveTargetOptionProps = {
  title: string;
  details: string;
  /** Whether the video is in the list or playlist. */
  isSaved: boolean;
  /** Shows a spinner in place of the checkbox, e.g. while YouTube is being asked. */
  isBusy?: boolean;
  /** Read-only on the Free plan: shows a lock, and pressing it calls `onToggle` to explain. */
  isLocked?: boolean;
  onToggle: () => void;
};

/** A list or playlist in the save sheet, with a checkbox to put the video in it or take it out. */
export function SaveTargetOption({
  title,
  details,
  isSaved,
  isBusy = false,
  isLocked = false,
  onToggle,
}: SaveTargetOptionProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${title}, ${details}`}
      accessibilityState={{ checked: isSaved, busy: isBusy, disabled: isBusy }}
      disabled={isBusy}
      onPress={onToggle}
      style={({ pressed }) => [styles.option, pressed && styles.pressedOption]}
    >
      <View style={styles.checkbox}>
        {isBusy ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <MaterialCommunityIcons
            name={isLocked ? 'lock-outline' : isSaved ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={CHECKBOX_SIZE}
            color={isSaved && !isLocked ? colors.accent : colors.textSecondary}
          />
        )}
      </View>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.details}>{details}</Text>
      </View>
    </Pressable>
  );
}

export function formatVideoCount(videoCount: number): string {
  return i18n.t('common.videoCount', { count: videoCount });
}

const CHECKBOX_SIZE = 24;

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 56,
    paddingHorizontal: spacing.medium,
    borderRadius: 12,
  },
  pressedOption: {
    backgroundColor: colors.surfaceBorder,
  },
  checkbox: {
    width: CHECKBOX_SIZE,
    height: CHECKBOX_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
  },
  details: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
