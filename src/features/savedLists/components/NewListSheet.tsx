import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/components/BottomSheet';
import { NameSheet } from '@/components/NameSheet';
import { ProLimitNotice } from '@/features/pro/components/ProLimitNotice';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import { LIST_NAME_FIELD } from '@/features/savedLists/savedVideoLists';

type NewListSheetProps = {
  isVisible: boolean;
  onClose: () => void;
};

/** Names a new list or, when the Free plan has no room for another one, offers VidBento Pro. */
export function NewListSheet({ isVisible, onClose }: NewListSheetProps) {
  const { t } = useTranslation();
  const { createList, canCreateList } = useSavedVideoLists();
  const { config } = useProAccess();

  if (!canCreateList) {
    return (
      <BottomSheet isVisible={isVisible} title={t('yourList.newList')} onClose={onClose}>
        <ProLimitNotice
          message={t('pro.listLimitReached', { count: config.freeListLimit })}
          onOpenPro={onClose}
        />
      </BottomSheet>
    );
  }

  return (
    <NameSheet
      {...LIST_NAME_FIELD}
      isVisible={isVisible}
      title={t('yourList.newList')}
      submitLabel={t('common.create')}
      onSubmit={createList}
      onClose={onClose}
    />
  );
}
