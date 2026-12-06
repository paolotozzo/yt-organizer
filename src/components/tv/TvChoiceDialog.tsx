import { Pressable, StyleSheet, Text } from 'react-native';

import { TvDialog, type TvDialogAnchor } from '@/components/tv/TvDialog';
import { colors } from '@/theme/colors';
import { tvControl, tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

export type TvChoice<Value> = {
  value: Value;
  label: string;
  description?: string;
};

type TvChoiceDialogProps<Value> = {
  isVisible: boolean;
  title: string;
  choices: readonly TvChoice<Value>[];
  selectedValue: Value;
  onPick: (value: Value) => void;
  onClose: () => void;
  /** Opens the list beside the control that opened it (see TvDialog). */
  anchor?: TvDialogAnchor;
};

/**
 * The TV's selector: a button shows the current value and opens this list to pick another, with
 * the focus starting on the current one. Picking closes it, and so does Back.
 */
export function TvChoiceDialog<Value>({
  isVisible,
  title,
  choices,
  selectedValue,
  onPick,
  onClose,
  anchor,
}: TvChoiceDialogProps<Value>) {
  const isCompact = anchor !== undefined;

  return (
    <TvDialog isVisible={isVisible} title={title} onClose={onClose} anchor={anchor}>
      {choices.map((choice) => (
        <ChoiceOption
          key={String(choice.value)}
          label={choice.label}
          description={choice.description}
          isSelected={choice.value === selectedValue}
          isCompact={isCompact}
          onPress={() => onPick(choice.value)}
        />
      ))}
    </TvDialog>
  );
}

type ChoiceOptionProps = {
  label: string;
  description?: string;
  isSelected: boolean;
  /** A menu's smaller line, for the anchored list. */
  isCompact: boolean;
  onPress: () => void;
};

function ChoiceOption({ label, description, isSelected, isCompact, onPress }: ChoiceOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      hasTVPreferredFocus={isSelected}
      onPress={onPress}
      style={({ focused }) => [styles.option, focused && styles.focusedOption]}
    >
      {({ focused }) => (
        <>
          <Text
            style={[
              styles.optionLabel,
              isCompact && styles.compactOptionLabel,
              isSelected && styles.selectedLabel,
              focused && styles.focusedText,
            ]}
          >
            {label}
          </Text>
          {description && !isCompact ? (
            <Text style={[styles.optionDescription, focused && styles.focusedText]}>
              {description}
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    gap: 2,
    paddingHorizontal: tvSpacing.medium,
    paddingVertical: tvSpacing.small + 2,
    borderRadius: 12,
  },
  focusedOption: {
    backgroundColor: tvFocus.borderColor,
  },
  optionLabel: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
  compactOptionLabel: {
    fontSize: tvControl.fontSize,
  },
  selectedLabel: {
    color: colors.accent,
  },
  optionDescription: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  focusedText: {
    color: colors.onAccent,
  },
});
