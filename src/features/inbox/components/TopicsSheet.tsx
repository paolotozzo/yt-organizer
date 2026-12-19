import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import type { IconName } from '@/components/IconButton';
import { NameForm, type NameValidationResult } from '@/components/NameForm';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SheetOption } from '@/components/SheetOption';
import { FOLDER_NAME_FIELD, type TopicFolder } from '@/features/folders/folderLibrary';
import {
  getNextTopicCheckState,
  getTopicCheckStates,
  getTopicMembershipChanges,
  type TopicCheckState,
} from '@/features/folders/topicChecks';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { ProLimitNotice } from '@/features/pro/components/ProLimitNotice';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type TopicsSheetProps = {
  isVisible: boolean;
  /** The channels whose topics are edited together. */
  channelIds: readonly string[];
  /** E.g. "Topics for Lex Fridman"; defaults to "Topics for 3 channels". */
  title?: string;
  /** Called after Done applied the changes, e.g. to clear the selection. */
  onApplied?: () => void;
  onClose: () => void;
};

/**
 * Picks the topics (folders) of one or more channels, like labels in Gmail. Each topic shows
 * whether all, some or none of the channels are in it; Done applies what was changed.
 */
export function TopicsSheet({
  isVisible,
  channelIds,
  title,
  onApplied,
  onClose,
}: TopicsSheetProps) {
  const { t } = useTranslation();
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);
  const channelsLabel = t('common.channelCount', { count: channelIds.length });

  function close() {
    setIsCreatingTopic(false);
    onClose();
  }

  return (
    <BottomSheet
      isVisible={isVisible}
      title={
        isCreatingTopic
          ? t('topics.newTopic')
          : (title ?? t('channels.topicsFor', { channel: channelsLabel }))
      }
      onClose={close}
    >
      {/* Mounted only while visible, so every opening starts from the current topics. */}
      {isVisible ? (
        <TopicChecklist
          channelIds={channelIds}
          isCreatingTopic={isCreatingTopic}
          onCreatingTopicChange={setIsCreatingTopic}
          onApplied={() => {
            onApplied?.();
            close();
          }}
          onCancel={close}
        />
      ) : null}
    </BottomSheet>
  );
}

type TopicChecklistProps = {
  channelIds: readonly string[];
  isCreatingTopic: boolean;
  onCreatingTopicChange: (isCreatingTopic: boolean) => void;
  onApplied: () => void;
  onCancel: () => void;
};

function TopicChecklist({
  channelIds,
  isCreatingTopic,
  onCreatingTopicChange,
  onApplied,
  onCancel,
}: TopicChecklistProps) {
  const { t } = useTranslation();
  const { library, lockedFolders, canCreateFolder, createFolder, changeFolderMemberships } =
    useChannelInbox();
  const { config } = useProAccess();
  const [initialStates] = useState(() => getTopicCheckStates(library, channelIds));
  const [currentStates, setCurrentStates] = useState(initialStates);
  const topicsScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const isNewTopicToRevealRef = useRef(false);

  function toggleTopic(folderId: string) {
    const initialState = initialStates[folderId] ?? 'unchecked';
    const currentState = currentStates[folderId] ?? initialState;
    setCurrentStates({
      ...currentStates,
      [folderId]: getNextTopicCheckState(initialState, currentState),
    });
  }

  function createTopicAndCheckIt(proposedName: string): NameValidationResult {
    const result = createFolder(proposedName);

    if (result.isValid && result.folderId) {
      setCurrentStates({ ...currentStates, [result.folderId]: 'checked' });
      isNewTopicToRevealRef.current = true;
      onCreatingTopicChange(false);
    }

    return result;
  }

  /** A new topic goes last, which a long list would leave out of sight. */
  function revealNewTopic() {
    if (isNewTopicToRevealRef.current) {
      isNewTopicToRevealRef.current = false;
      topicsScrollRef.current?.scrollToEnd({ animated: false });
    }
  }

  function applyChanges() {
    changeFolderMemberships(
      [...channelIds],
      getTopicMembershipChanges(initialStates, currentStates),
    );
    onApplied();
  }

  if (isCreatingTopic && !canCreateFolder) {
    return (
      <ProLimitNotice
        message={t('pro.topicLimitReached', { count: config.freeTopicLimit })}
        onOpenPro={onCancel}
      />
    );
  }

  if (isCreatingTopic) {
    return (
      <NameForm
        {...FOLDER_NAME_FIELD}
        submitLabel={t('common.create')}
        onSubmit={createTopicAndCheckIt}
        onCancel={() => onCreatingTopicChange(false)}
      />
    );
  }

  return (
    <View style={styles.checklist}>
      {/* Above the list, not in it, so it stays in view however long the list is. */}
      <SheetOption
        iconName="folder-plus-outline"
        label={t('topics.newTopicEllipsis')}
        tone="accent"
        onPress={() => onCreatingTopicChange(true)}
      />
      <ScrollView
        ref={topicsScrollRef}
        onContentSizeChange={revealNewTopic}
        contentContainerStyle={styles.topics}
      >
        {library.folders.map((folder) => (
          <TopicOption
            key={folder.id}
            folder={folder}
            checkState={currentStates[folder.id] ?? 'unchecked'}
            onPress={() => toggleTopic(folder.id)}
          />
        ))}
        {/* Not tappable here: leaving for the Pro screen would drop the ticks made so far. */}
        {lockedFolders.map((folder) => (
          <SheetOption
            key={folder.id}
            iconName="lock-outline"
            label={folder.name}
            isDisabled
            accessibilityHint={t('pro.lockedHint')}
            onPress={NO_ACTION}
          />
        ))}
      </ScrollView>
      <View style={styles.buttons}>
        <PrimaryButton label={t('common.cancel')} variant="outlined" onPress={onCancel} style={styles.button} />
        <PrimaryButton label={t('common.done')} onPress={applyChanges} style={styles.button} />
      </View>
    </View>
  );
}

const NO_ACTION = () => {};

const CHECK_ICON_BY_STATE: Record<TopicCheckState, IconName> = {
  checked: 'checkbox-marked',
  partial: 'minus-box',
  unchecked: 'checkbox-blank-outline',
};

const CHECK_DESCRIPTION_BY_STATE: Record<TopicCheckState, string> = {
  checked: 'all selected channels are in it',
  partial: 'some selected channels are in it',
  unchecked: 'not in it',
};

type TopicOptionProps = {
  folder: TopicFolder;
  checkState: TopicCheckState;
  onPress: () => void;
};

function TopicOption({ folder, checkState, onPress }: TopicOptionProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${folder.name}, ${CHECK_DESCRIPTION_BY_STATE[checkState]}`}
      accessibilityState={{
        checked: checkState === 'partial' ? 'mixed' : checkState === 'checked',
      }}
      onPress={onPress}
      style={({ pressed }) => [styles.topic, pressed && styles.pressedTopic]}
    >
      <MaterialCommunityIcons
        name={CHECK_ICON_BY_STATE[checkState]}
        size={24}
        color={checkState === 'unchecked' ? colors.textSecondary : colors.accent}
      />
      <Text style={styles.topicName} numberOfLines={1}>
        {folder.name}
      </Text>
      {folder.isPinned ? (
        <MaterialCommunityIcons name="pin" size={16} color={colors.textSecondary} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  checklist: {
    flexShrink: 1,
    gap: spacing.small,
  },
  topics: {
    gap: spacing.extraSmall,
  },
  topic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
    paddingHorizontal: spacing.medium,
    borderRadius: 12,
  },
  pressedTopic: {
    backgroundColor: colors.surfaceBorder,
  },
  topicName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  button: {
    flex: 1,
  },
});
