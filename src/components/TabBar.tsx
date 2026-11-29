import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/colors';

export type Tab<Key extends string> = {
  key: Key;
  label: string;
};

type TabBarProps<Key extends string> = {
  tabs: readonly Tab<Key>[];
  selectedKey: Key;
  onSelect: (key: Key) => void;
};

/** A row of text tabs; the selected one is underlined in the accent color. */
export function TabBar<Key extends string>({ tabs, selectedKey, onSelect }: TabBarProps<Key>) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const isSelected = tab.key === selectedKey;

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(tab.key)}
            style={styles.tab}
          >
            <Text style={[styles.label, isSelected && styles.selectedLabel]}>{tab.label}</Text>
            <View style={[styles.underline, isSelected && styles.selectedUnderline]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: spacing.large,
    paddingHorizontal: spacing.medium,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  tab: {
    alignItems: 'center',
    gap: spacing.small,
    paddingTop: spacing.small,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 16,
    fontWeight: '600',
  },
  selectedLabel: {
    color: colors.textPrimary,
  },
  underline: {
    alignSelf: 'stretch',
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  selectedUnderline: {
    backgroundColor: colors.accent,
  },
});
