import { Text, View } from 'react-native';

import { SheetOption } from '@/components/SheetOption';
import { openProScreen } from '@/features/pro/openProScreen';
import { useSavedVideoLists } from '@/features/savedLists/SavedVideoListsProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import { useVideoListMembership } from '@/features/savedLists/useVideoListMembership';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { SaveTargetOption, formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { saveSheetStyles } from '@/features/videos/components/saveSheetStyles';
import { useTranslation } from 'react-i18next';

type SavedListsSectionProps = {
  video: ChannelVideo;
  channel: VideoChannel;
  onCreateList: () => void;
  /** Closes the sheet before the Pro screen opens for a list that is read-only on Free. */
  onClose: () => void;
};

/** The user's own lists in the save sheet, each with a checkbox. */
export function SavedListsSection({
  video,
  channel,
  onCreateList,
  onClose,
}: SavedListsSectionProps) {
  const { t } = useTranslation();
  const { lists, hasVideo, toggleVideo } = useVideoListMembership(video, channel);
  const { isListEditable } = useSavedVideoLists();

  return (
    <View style={saveSheetStyles.section}>
      <Text style={saveSheetStyles.sectionTitle}>{t('savedLists.yourLists')}</Text>
      {lists.map((list) => (
        <SaveTargetOption
          key={list.id}
          title={list.name}
          details={formatVideoCount(list.videos.length)}
          isSaved={hasVideo(list)}
          isLocked={!isListEditable(list.id)}
          onToggle={() => {
            if (isListEditable(list.id)) {
              toggleVideo(list);
            } else {
              onClose();
              openProScreen();
            }
          }}
        />
      ))}
      <SheetOption
        iconName="bookmark-plus-outline"
        label={t('savedLists.newListEllipsis')}
        tone="accent"
        onPress={onCreateList}
      />
    </View>
  );
}
