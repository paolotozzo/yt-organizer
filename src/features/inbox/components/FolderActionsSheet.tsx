import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showAlert } from '@/components/appAlert';
import { BottomSheet } from '@/components/BottomSheet';
import { NameSheet } from '@/components/NameSheet';
import { SheetOption } from '@/components/SheetOption';
import { FOLDER_NAME_FIELD, type TopicFolder } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type FolderActionsSheetProps = {
  /** The folder to act on; the sheet is hidden while this is null. */
  folder: TopicFolder | null;
  onClose: () => void;
  /** Called after the folder was deleted, e.g. to show "All" again. */
  onDeleted: () => void;
};

/** Rename, pin or delete a folder, opened from its topic pill. */
export function FolderActionsSheet({ folder, onClose, onDeleted }: FolderActionsSheetProps) {
  const { t } = useTranslation();
  const { renameFolder, deleteFolder, setFolderPinned } = useChannelInbox();
  // Kept apart from `folder`, so the rename sheet stays open after this menu closes.
  const [folderToRename, setFolderToRename] = useState<TopicFolder | null>(null);

  function startRenaming(folderToName: TopicFolder) {
    onClose();
    setFolderToRename(folderToName);
  }

  function togglePinned(folderToPin: TopicFolder) {
    setFolderPinned(folderToPin.id, !folderToPin.isPinned);
    onClose();
  }

  function confirmDelete(folderToDelete: TopicFolder) {
    onClose();
    showAlert(
      t('topics.deleteTitle', { name: folderToDelete.name }),
      t('topics.deleteMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteFolder(folderToDelete.id);
            onDeleted();
          },
        },
      ],
    );
  }

  return (
    <>
      <BottomSheet isVisible={folder !== null} title={folder?.name ?? ''} onClose={onClose}>
        {folder ? (
          <View style={styles.options}>
            <SheetOption
              iconName="pencil-outline"
              label={t('common.rename')}
              onPress={() => startRenaming(folder)}
            />
            <SheetOption
              iconName={folder.isPinned ? 'pin-off-outline' : 'pin-outline'}
              label={folder.isPinned ? t('topics.unpin') : t('topics.pin')}
              onPress={() => togglePinned(folder)}
            />
            <SheetOption
              iconName="trash-can-outline"
              label={t('topics.delete')}
              tone="danger"
              onPress={() => confirmDelete(folder)}
            />
          </View>
        ) : null}
      </BottomSheet>
      <NameSheet
        {...FOLDER_NAME_FIELD}
        isVisible={folderToRename !== null}
        title={t('topics.rename')}
        submitLabel={t('common.save')}
        initialName={folderToRename?.name ?? ''}
        onSubmit={(proposedName) => renameFolder(folderToRename?.id ?? '', proposedName)}
        onClose={() => setFolderToRename(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: spacing.extraSmall,
  },
});
