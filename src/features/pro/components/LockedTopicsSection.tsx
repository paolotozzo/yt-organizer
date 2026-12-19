import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { TopicFolder } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { formatDayAndTime } from '@/i18n/formatting';
import { colors, spacing } from '@/theme/colors';

import { openProScreen } from '../openProScreen';
import { useProAccess } from '../ProAccessProvider';

/**
 * Below the topics on Free, when there are more topics than the plan keeps: the locked ones by
 * name, each opening the Pro screen, and the way to change which topics stay active.
 */
export function LockedTopicsSection() {
  const { t } = useTranslation();
  const { library, lockedFolders, nextActiveTopicChangeAt } = useChannelInbox();
  const [isChoosing, setIsChoosing] = useState(false);

  if (lockedFolders.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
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
          onPress={openProScreen}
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
        label={t('pro.lockedTopics.change')}
        isDisabled={nextActiveTopicChangeAt !== null}
        onPress={() => setIsChoosing(true)}
      />
      {nextActiveTopicChangeAt !== null ? (
        <Text style={styles.detail}>
          {t('pro.lockedTopics.nextChange', { date: formatDayAndTime(nextActiveTopicChangeAt) })}
        </Text>
      ) : null}
      <ChooseActiveTopicsSheet
        isVisible={isChoosing}
        topics={[...library.folders, ...lockedFolders]}
        initiallyActiveIds={library.folders.map((folder) => folder.id)}
        onClose={() => setIsChoosing(false)}
      />
    </View>
  );
}

type ChooseActiveTopicsSheetProps = {
  isVisible: boolean;
  topics: TopicFolder[];
  initiallyActiveIds: string[];
  onClose: () => void;
};

function ChooseActiveTopicsSheet({
  isVisible,
  topics,
  initiallyActiveIds,
  onClose,
}: ChooseActiveTopicsSheetProps) {
  const { t } = useTranslation();

  return (
    <BottomSheet isVisible={isVisible} title={t('pro.chooseTopics.title')} onClose={onClose}>
      {/* Mounted only while visible, so every opening starts from the current choice. */}
      {isVisible ? (
        <ActiveTopicPicker
          topics={topics}
          initiallyActiveIds={initiallyActiveIds}
          onDone={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}

function ActiveTopicPicker({
  topics,
  initiallyActiveIds,
  onDone,
}: Omit<ChooseActiveTopicsSheetProps, 'isVisible' | 'onClose'> & { onDone: () => void }) {
  const { t } = useTranslation();
  const { config } = useProAccess();
  const { chooseActiveFolders } = useChannelInbox();
  const [selectedIds, setSelectedIds] = useState(initiallyActiveIds);
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const limit = config.freeTopicLimit;

  function toggle(folderId: string) {
    setSelectedIds((current) => {
      if (current.includes(folderId)) {
        return current.filter((selectedId) => selectedId !== folderId);
      }

      // At the limit, the oldest pick makes room for the new one.
      return [...current, folderId].slice(-limit);
    });
  }

  async function save() {
    setIsSaving(true);
    setProblem(null);

    try {
      await chooseActiveFolders(selectedIds);
      onDone();
    } catch (error) {
      console.warn('Could not save the active topics', error);
      setProblem(
        isPermissionDenied(error) ? t('pro.chooseTopics.tooSoon') : t('pro.chooseTopics.failed'),
      );
      setIsSaving(false);
    }
  }

  return (
    <View style={styles.picker}>
      <Text style={styles.detail}>
        {t('pro.chooseTopics.detail', { count: limit, days: config.activeTopicSwapDays })}
      </Text>
      <ScrollView style={styles.pickerList}>
        {topics.map((folder) => {
          const isSelected = selectedIds.includes(folder.id);

          return (
            <Pressable
              key={folder.id}
              accessibilityRole="checkbox"
              accessibilityLabel={folder.name}
              accessibilityState={{ checked: isSelected }}
              onPress={() => toggle(folder.id)}
              style={({ pressed }) => [styles.pickerRow, pressed && styles.pressedRow]}
            >
              <MaterialCommunityIcons
                name={isSelected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={22}
                color={isSelected ? colors.accent : colors.textSecondary}
              />
              <Text style={styles.pickerName} numberOfLines={1}>
                {folder.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <PrimaryButton
        label={t('pro.chooseTopics.save')}
        isLoading={isSaving}
        isDisabled={selectedIds.length === 0}
        onPress={save}
      />
    </View>
  );
}

/** Firestore's refusal, which the rules give when the topics changed too recently. */
function isPermissionDenied(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'permission-denied' || code === 'firestore/permission-denied';
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.small,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.large,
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
  picker: {
    gap: spacing.medium,
  },
  pickerList: {
    maxHeight: 360,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 48,
  },
  pickerName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
  },
  problem: {
    color: colors.danger,
    fontSize: 14,
  },
});
