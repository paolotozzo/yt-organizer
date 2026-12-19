import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { SheetOption } from '@/components/SheetOption';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useExplainLockedTopic } from '@/features/pro/components/LockedTopicDialog';
import { spacing } from '@/theme/colors';

import { TopicNameStep } from './NewTopicSheet';
import { TopicChannelPicker } from './TopicChannelPicker';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

type TopicMenuStep =
  | { kind: 'menu' }
  | { kind: 'naming' }
  | { kind: 'choosingTopic' }
  | { kind: 'pickingChannels'; folderId: string; folderName: string; isNewTopic: boolean };

type TopicMenuSheetProps = {
  isVisible: boolean;
  onClose: () => void;
};

/**
 * What the "+" beside the topic pills opens: make a new topic, or put channels into a topic
 * that exists. Both end in a list of channels to tick, which is where people expect to find it.
 */
export function TopicMenuSheet({ isVisible, onClose }: TopicMenuSheetProps) {
  const { t } = useTranslation();
  const { library, lockedFolders } = useChannelInbox();
  const explainLockedTopic = useExplainLockedTopic();
  const [step, setStep] = useState<TopicMenuStep>({ kind: 'menu' });

  function close() {
    setStep({ kind: 'menu' });
    onClose();
  }

  return (
    <BottomSheet isVisible={isVisible} title={describeTitle(step)} onClose={close}>
      {isVisible && step.kind === 'menu' ? (
        <>
          <SheetOption
            iconName="folder-plus-outline"
            label={t('topics.newTopic')}
            tone="accent"
            onPress={() => setStep({ kind: 'naming' })}
          />
          <SheetOption
            iconName="playlist-plus"
            label={t('topics.addChannelsToTopic')}
            isDisabled={library.folders.length === 0}
            onPress={() => setStep({ kind: 'choosingTopic' })}
          />
        </>
      ) : null}
      {isVisible && step.kind === 'naming' ? (
        <TopicNameStep
          onCreated={(folderId, folderName) =>
            setStep({ kind: 'pickingChannels', folderId, folderName, isNewTopic: true })
          }
          onCancel={close}
        />
      ) : null}
      {isVisible && step.kind === 'choosingTopic' ? (
        <ScrollView contentContainerStyle={styles.topics}>
          {library.folders.map((folder) => (
            <SheetOption
              key={folder.id}
              iconName={folder.isPinned ? 'pin' : 'folder-outline'}
              label={folder.name}
              onPress={() =>
                setStep({
                  kind: 'pickingChannels',
                  folderId: folder.id,
                  folderName: folder.name,
                  isNewTopic: false,
                })
              }
            />
          ))}
          {lockedFolders.map((folder) => (
            <SheetOption
              key={folder.id}
              iconName="lock-outline"
              label={folder.name}
              isDimmed
              accessibilityHint={t('pro.lockedHint')}
              onPress={() => {
                close();
                explainLockedTopic(folder.name);
              }}
            />
          ))}
        </ScrollView>
      ) : null}
      {isVisible && step.kind === 'pickingChannels' ? (
        <TopicChannelPicker
          folderId={step.folderId}
          mode={step.isNewTopic ? 'new' : 'existing'}
          hint={
            step.isNewTopic
              ? t('topics.pickChannelsNew')
              : t('topics.tickChannels', { topic: step.folderName })
          }
          onDone={close}
        />
      ) : null}
    </BottomSheet>
  );
}

function describeTitle(step: TopicMenuStep): string {
  switch (step.kind) {
    case 'menu':
      return i18n.t('navigation.topics');
    case 'naming':
      return i18n.t('topics.newTopic');
    case 'choosingTopic':
      return i18n.t('topics.chooseTopic');
    case 'pickingChannels':
      return i18n.t('topics.channelsIn', { topic: step.folderName });
  }
}

const styles = StyleSheet.create({
  topics: {
    gap: spacing.extraSmall,
  },
});
