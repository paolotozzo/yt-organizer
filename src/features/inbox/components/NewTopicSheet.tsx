import { useState } from 'react';

import { BottomSheet } from '@/components/BottomSheet';
import { NameForm, type NameValidationResult } from '@/components/NameForm';
import { FOLDER_NAME_FIELD } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { ProLimitNotice } from '@/features/pro/components/ProLimitNotice';
import { useProAccess } from '@/features/pro/ProAccessProvider';

import { TopicChannelPicker } from './TopicChannelPicker';
import { useTranslation } from 'react-i18next';

type NewTopicStep =
  | { kind: 'naming' }
  | { kind: 'pickingChannels'; folderId: string; folderName: string };

type NewTopicSheetProps = {
  isVisible: boolean;
  onClose: () => void;
};

/**
 * Creates a topic in two steps: name it, then pick the channels that belong in it. It is the
 * first-run guide's action and the empty Topics screen's action, so a new account ends up with a
 * topic that has channels, which Topics and Home need to show anything.
 */
export function NewTopicSheet({ isVisible, onClose }: NewTopicSheetProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<NewTopicStep>({ kind: 'naming' });

  function close() {
    setStep({ kind: 'naming' });
    onClose();
  }

  return (
    <BottomSheet
      isVisible={isVisible}
      title={
        step.kind === 'naming'
          ? t('topics.newTopic')
          : t('topics.channelsFor', { topic: step.folderName })
      }
      onClose={close}
    >
      {/* Mounted only while visible, so every opening starts from a blank name. */}
      {isVisible && step.kind === 'naming' ? (
        <TopicNameStep
          onCreated={(folderId, folderName) =>
            setStep({ kind: 'pickingChannels', folderId, folderName })
          }
          onCancel={close}
        />
      ) : null}
      {isVisible && step.kind === 'pickingChannels' ? (
        <TopicChannelPicker
          folderId={step.folderId}
          mode="new"
          hint={t('topics.pickChannelsNewFromChannels')}
          onDone={close}
        />
      ) : null}
    </BottomSheet>
  );
}

export function TopicNameStep({
  onCreated,
  onCancel,
}: {
  onCreated: (folderId: string, folderName: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { createFolder, canCreateFolder } = useChannelInbox();
  const { config } = useProAccess();

  if (!canCreateFolder) {
    return (
      <ProLimitNotice
        message={t('pro.topicLimitReached', { count: config.freeTopicLimit })}
        onOpenPro={onCancel}
      />
    );
  }

  function createTopic(proposedName: string): NameValidationResult {
    const result = createFolder(proposedName);

    if (result.isValid && result.folderId) {
      onCreated(result.folderId, result.folderName);
    }

    return result;
  }

  return (
    <NameForm {...FOLDER_NAME_FIELD} submitLabel={t('common.next')} onSubmit={createTopic} onCancel={onCancel} />
  );
}
