import { useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { TvCheckRow, TvListRow } from '@/components/tv/TvListRow';
import { TvNameForm } from '@/components/tv/TvNameForm';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { TvYoutubePlaylistRows } from '@/features/playlists/components/tv/TvYoutubePlaylistRows';
import { LIST_NAME_FIELD } from '@/features/savedLists/savedVideoLists';
import { useVideoListMembership } from '@/features/savedLists/useVideoListMembership';

import { TvPlayerSidePanel } from './TvPlayerSidePanel';
import { tvSidePanelStyles } from './tvSidePanelStyles';
import { i18n } from '@/i18n/i18n';

type TvSaveVideoPanelProps = {
  video: QueuedVideo;
  onClose: () => void;
};

/**
 * The phone's save sheet for the TV, beside the shrunk video: a checkbox for each of the user's
 * own lists and YouTube playlists, to put the video in or take it out, and a way to make a list.
 */
export function TvSaveVideoPanel({ video, onClose }: TvSaveVideoPanelProps) {
  const [isNamingList, setIsNamingList] = useState(false);
  const { lists, hasVideo, toggleVideo, createListWithVideo } = useVideoListMembership(video, {
    channelId: video.channelId,
    title: video.channelTitle,
    thumbnailUrl: video.channelThumbnailUrl,
  });
  const stopNaming = () => setIsNamingList(false);

  if (isNamingList) {
    return (
      <TvPlayerSidePanel key="newList" onClose={stopNaming}>
        <Text style={tvSidePanelStyles.title}>{i18n.t('yourList.newList')}</Text>
        <TvNameForm
          {...LIST_NAME_FIELD}
          submitLabel={i18n.t('videos.createAndSave')}
          onSubmit={(proposedName) => {
            const result = createListWithVideo(proposedName);

            if (result.isValid) {
              stopNaming();
            }

            return result;
          }}
          onCancel={stopNaming}
        />
      </TvPlayerSidePanel>
    );
  }

  return (
    <TvPlayerSidePanel key="lists" onClose={onClose}>
      <Text style={tvSidePanelStyles.title}>{i18n.t('videos.saveTo')}</Text>
      <ScrollView
        style={tvSidePanelStyles.list}
        contentContainerStyle={tvSidePanelStyles.listContent}
      >
        <Text style={tvSidePanelStyles.heading}>{i18n.t('savedLists.yourLists')}</Text>
        {lists.map((list, index) => (
          <TvCheckRow
            key={list.id}
            label={list.name}
            isChecked={hasVideo(list)}
            hasTVPreferredFocus={index === 0}
            onPress={() => toggleVideo(list)}
          />
        ))}
        <TvListRow
          label={i18n.t('yourList.newList')}
          iconName="plus"
          isProminent
          hasTVPreferredFocus={lists.length === 0}
          onPress={() => setIsNamingList(true)}
        />
        <Text style={tvSidePanelStyles.heading}>{i18n.t('playlists.youtubePlaylists')}</Text>
        <TvYoutubePlaylistRows videoId={video.videoId} />
      </ScrollView>
    </TvPlayerSidePanel>
  );
}
