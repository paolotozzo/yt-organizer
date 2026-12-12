import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';

import { NewTopicSheet } from './NewTopicSheet';

/**
 * Shown on Channels until the account has a topic: explains what topics are for and leads into
 * creating the first one and picking its channels, which Topics and Home need.
 */
export function FirstTopicGuide() {
  const [isNewTopicSheetVisible, setIsNewTopicSheetVisible] = useState(false);

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <MaterialCommunityIcons name="folder-star-outline" size={22} color={colors.accent} />
        <Text style={styles.title} accessibilityRole="header">
          Sort your subscriptions into topics
        </Text>
      </View>
      <Text style={styles.body}>
        Group channels into topics like Cooking or Tech. Topics then shows their newest videos
        together, and Home plans what to watch from them.
      </Text>
      <PrimaryButton
        label="Create your first topic"
        onPress={() => setIsNewTopicSheetVisible(true)}
      />
      <NewTopicSheet
        isVisible={isNewTopicSheetVisible}
        onClose={() => setIsNewTopicSheetVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  title: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  body: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: spacing.small,
  },
});
