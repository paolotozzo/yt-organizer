import { Pressable, StyleSheet, Text } from 'react-native';

import { TvDialog } from '@/components/tv/TvDialog';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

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
}: TvChoiceDialogProps<Value>) {
  return (
    <TvDialog isVisible={isVisible} title={title} onClose={onClose}>
      {choices.map((choice) => (
        <ChoiceOption
          key={String(choice.value)}
          label={choice.label}
          description={choice.description}
          isSelected={choice.value === selectedValue}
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
  onPress: () => void;
};

function ChoiceOption({ label, description, isSelected, onPress }: ChoiceOptionProps) {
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
              isSelected && styles.selectedLabel,
              focused && styles.focusedText,
            ]}
          >
            {label}
          </Text>
          {description ? (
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
