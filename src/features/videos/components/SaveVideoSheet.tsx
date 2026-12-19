import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { NameForm, type NameValidationResult } from '@/components/NameForm';
import { YoutubePlaylistsSection } from '@/features/playlists/components/YoutubePlaylistsSection';
import { SavedListsSection } from '@/features/savedLists/components/SavedListsSection';
import { ProLimitNotice } from '@/features/pro/components/ProLimitNotice';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import {
  useSavedVideoLists,
  type VideoChannel,
} from '@/features/savedLists/SavedVideoListsProvider';
import { LIST_NAME_FIELD } from '@/features/savedLists/savedVideoLists';
import { useVideoListMembership } from '@/features/savedLists/useVideoListMembership';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type SaveVideoSheetProps = {
  /** The video to save; the sheet is hidden while this is null. */
  video: ChannelVideo | null;
  channel: VideoChannel;
  onClose: () => void;
};

/**
 * Puts a video in any of the user's own lists (free) and YouTube playlists, or takes it out.
 */
export function SaveVideoSheet({ video, channel, onClose }: SaveVideoSheetProps) {
  const { t } = useTranslation();
  const [isCreatingList, setIsCreatingList] = useState(false);
  const { access } = useProAccess();

  function close() {
    setIsCreatingList(false);
    onClose();
  }

  return (
    <BottomSheet
      isVisible={video !== null}
      title={isCreatingList ? t('yourList.newList') : t('videos.saveTo')}
      onClose={close}
    >
      {/* Mounted only while visible, so playlists load on demand and each video starts fresh. */}
      {video && isCreatingList ? (
        <NewListForm
          video={video}
          channel={channel}
          onDone={() => setIsCreatingList(false)}
          onOpenPro={close}
        />
      ) : video ? (
        <ScrollView key={video.videoId} contentContainerStyle={styles.content}>
          <Text style={styles.videoTitle} numberOfLines={2}>
            {video.title}
          </Text>
          <SavedListsSection
            video={video}
            channel={channel}
            onCreateList={() => setIsCreatingList(true)}
            onClose={close}
          />
          {access.hasFullAccess ? (
            <YoutubePlaylistsSection videoId={video.videoId} />
          ) : (
            <ProLimitNotice message={t('pro.playlistsLocked')} onOpenPro={close} />
          )}
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}

type NewListFormProps = {
  video: ChannelVideo;
  channel: VideoChannel;
  onDone: () => void;
  onOpenPro: () => void;
};

/** Names a new list and saves the video into it straight away. */
function NewListForm({ video, channel, onDone, onOpenPro }: NewListFormProps) {
  const { t } = useTranslation();
  const { createListWithVideo } = useVideoListMembership(video, channel);
  const { canCreateList } = useSavedVideoLists();
  const { config } = useProAccess();

  if (!canCreateList) {
    return (
      <ProLimitNotice
        message={t('pro.listLimitReached', { count: config.freeListLimit })}
        onOpenPro={onOpenPro}
      />
    );
  }

  function submit(proposedName: string): NameValidationResult {
    const result = createListWithVideo(proposedName);

    if (result.isValid) {
      onDone();
    }

    return result;
  }

  return (
    <NameForm
      {...LIST_NAME_FIELD}
      submitLabel={t('savedLists.createAndSave')}
      onSubmit={submit}
      onCancel={onDone}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.small,
  },
  videoTitle: {
    color: colors.textSecondary,
    fontSize: 14,
  },
});
