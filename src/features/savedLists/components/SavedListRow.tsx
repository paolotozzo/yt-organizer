import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SavedVideoList } from '@/features/savedLists/savedVideoLists';
import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { colors, spacing } from '@/theme/colors';

/** One of the user's lists, with how many videos it holds; tapping opens it. */
export function SavedListRow({ list, onPress }: { list: SavedVideoList; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${list.name}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <MaterialCommunityIcons name="bookmark-outline" size={22} color={colors.textPrimary} />
      <View style={styles.rowTexts}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {list.name}
        </Text>
        <Text style={styles.rowDetails}>{formatVideoCount(list.videos.length)}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 60,
    paddingHorizontal: spacing.medium,
    borderRadius: 12,
  },
  pressedRow: {
    backgroundColor: colors.surface,
  },
  rowTexts: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
  },
  rowDetails: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
