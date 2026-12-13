import { Text, View } from 'react-native';

import { SheetOption } from '@/components/SheetOption';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import { useVideoListMembership } from '@/features/savedLists/useVideoListMembership';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { SaveTargetOption, formatVideoCount } from '@/features/videos/components/SaveTargetOption';
import { saveSheetStyles } from '@/features/videos/components/saveSheetStyles';

type SavedListsSectionProps = {
  video: ChannelVideo;
  channel: VideoChannel;
  onCreateList: () => void;
};

/** The user's own lists in the save sheet, each with a checkbox. */
export function SavedListsSection({ video, channel, onCreateList }: SavedListsSectionProps) {
  const { lists, hasVideo, toggleVideo } = useVideoListMembership(video, channel);

  return (
    <View style={saveSheetStyles.section}>
      <Text style={saveSheetStyles.sectionTitle}>Your lists</Text>
      {lists.map((list) => (
        <SaveTargetOption
          key={list.id}
          title={list.name}
          details={formatVideoCount(list.videos.length)}
          isSaved={hasVideo(list)}
          onToggle={() => toggleVideo(list)}
        />
      ))}
      <SheetOption
        iconName="bookmark-plus-outline"
        label="New list…"
        tone="accent"
        onPress={onCreateList}
      />
    </View>
  );
}
