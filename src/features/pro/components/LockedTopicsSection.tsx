import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { colors, spacing } from '@/theme/colors';

import { openProScreen } from '../openProScreen';
import { useExplainLockedTopic } from './LockedTopicDialog';

/**
 * Below the topics on Free, when there are more topics than the plan keeps: the locked ones by
 * name, each saying why it is locked, and the way to Pro, which unlocks them.
 */
export function LockedTopicsSection() {
  const { t } = useTranslation();
  const { lockedFolders } = useChannelInbox();
  const explainLockedTopic = useExplainLockedTopic();
  const { isDesktop } = useDesktopLayout();

  if (lockedFolders.length === 0) {
    return null;
  }

  return (
    <View style={[styles.section, isDesktop && styles.desktopSection]}>
      <Text style={styles.title} accessibilityRole="header">
        {t('pro.lockedTopics.title')}
      </Text>
      <Text style={styles.detail}>
        {t('pro.lockedTopics.detail', { count: lockedFolders.length })}
      </Text>
      {lockedFolders.map((folder) => (
        <Pressable
          key={folder.id}
          accessibilityRole="button"
          accessibilityLabel={folder.name}
          accessibilityHint={t('pro.lockedHint')}
          onPress={() => explainLockedTopic(folder.name)}
          style={({ pressed }) => [styles.lockedRow, pressed && styles.pressedRow]}
        >
          <MaterialCommunityIcons name="lock-outline" size={20} color={colors.textSecondary} />
          <Text style={styles.lockedName} numberOfLines={1}>
            {folder.name}
          </Text>
        </Pressable>
      ))}
      <PrimaryButton
        variant="outlined"
        style={isDesktop ? styles.desktopButton : undefined}
        label={t('pro.seePro')}
        onPress={openProScreen}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.small,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.large,
  },
  // The desktop page already has its own side padding.
  desktopSection: {
    paddingHorizontal: 0,
  },
  desktopButton: {
    alignSelf: 'flex-start',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  detail: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 48,
  },
  pressedRow: {
    opacity: 0.7,
  },
  lockedName: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 16,
  },
});
