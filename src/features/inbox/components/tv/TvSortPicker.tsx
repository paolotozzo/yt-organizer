import { useState } from 'react';

import { TvButton } from '@/components/tv/TvButton';
import { TvChoiceDialog } from '@/components/tv/TvChoiceDialog';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { CHANNEL_SORT_ORDERS, type ChannelSortOrder } from '@/features/sorting/channelSorting';

/** "Sorted by …" for the TV Home, with the same orders as the phone, picked in a dialog. */
export function TvSortPicker() {
  const { sortOrder, setSortOrder, sortProgress } = useChannelInbox();
  const [isDialogVisible, setIsDialogVisible] = useState(false);
  const selectedOption = CHANNEL_SORT_ORDERS.find((option) => option.value === sortOrder);

  function pickSortOrder(nextSortOrder: ChannelSortOrder) {
    setSortOrder(nextSortOrder);
    setIsDialogVisible(false);
  }

  return (
    <>
      <TvButton
        label={`Sorted by ${selectedOption?.label ?? ''}`}
        iconName="sort"
        isBusy={sortProgress.status !== 'idle'}
        onPress={() => setIsDialogVisible(true)}
      />

      <TvChoiceDialog
        isVisible={isDialogVisible}
        title="Sort channels"
        choices={CHANNEL_SORT_ORDERS}
        selectedValue={sortOrder}
        onPick={pickSortOrder}
        onClose={() => setIsDialogVisible(false)}
      />
    </>
  );
}
