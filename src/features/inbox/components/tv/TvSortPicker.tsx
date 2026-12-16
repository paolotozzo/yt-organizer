import { useRef, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvChoiceDialog } from '@/components/tv/TvChoiceDialog';
import { TV_ANCHORED_DIALOG_WIDTH, type TvDialogAnchor } from '@/components/tv/TvDialog';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { CHANNEL_SORT_ORDERS, type ChannelSortOrder } from '@/features/sorting/channelSorting';
import { tvSpacing } from '@/theme/tvTheme';
import { useTranslation } from 'react-i18next';

type TvSortPickerProps = {
  /** The pill's layout, as for a TvButton. */
  style?: StyleProp<ViewStyle>;
};

/**
 * The channel list's sort order: a pill that always shows the current order and opens a short
 * menu just below it, right edges lined up, with the same orders as the phone. Back closes the
 * menu without a change.
 */
export function TvSortPicker({ style }: TvSortPickerProps) {
  const { t } = useTranslation();
  const { sortOrder, setSortOrder, sortProgress } = useChannelInbox();
  const pillRef = useRef<TvFocusableView>(null);
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  // Kept after closing, so the menu fades out where it was.
  const [menuAnchor, setMenuAnchor] = useState<TvDialogAnchor>();
  const selectedOption = CHANNEL_SORT_ORDERS.find((option) => option.value === sortOrder);

  function openMenu() {
    pillRef.current?.measureInWindow((left, top, width, height) => {
      setMenuAnchor({
        left: left + width - TV_ANCHORED_DIALOG_WIDTH,
        top: top + height + tvSpacing.small,
      });
      setIsMenuVisible(true);
    });
  }

  function pickSortOrder(nextSortOrder: ChannelSortOrder) {
    setSortOrder(nextSortOrder);
    setIsMenuVisible(false);
  }

  return (
    <>
      <TvButton
        viewRef={pillRef}
        label={selectedOption?.label ?? t('inbox.sort.button')}
        accessibilityLabel={t('inbox.sort.sortedByPlain', { order: selectedOption?.label ?? '' })}
        iconName="sort"
        isBusy={sortProgress.status !== 'idle'}
        onPress={openMenu}
        style={style}
      />

      <TvChoiceDialog
        isVisible={isMenuVisible}
        title={t('inbox.sort.title')}
        choices={CHANNEL_SORT_ORDERS}
        selectedValue={sortOrder}
        onPick={pickSortOrder}
        onClose={() => setIsMenuVisible(false)}
        anchor={menuAnchor}
      />
    </>
  );
}
