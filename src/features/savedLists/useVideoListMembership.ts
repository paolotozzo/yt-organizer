import type { ChannelVideo } from '@/features/videos/channelVideo';

import {
  useSavedVideoLists,
  type ListNameResult,
  type VideoChannel,
} from './SavedVideoListsProvider';
import { isVideoInList, type SavedVideoList } from './savedVideoLists';

/** The user's own lists, free and instant to change, and which of them have the video. */
export function useVideoListMembership(video: ChannelVideo, channel: VideoChannel) {
  const { library, createList, addVideoToList, removeVideoFromList } = useSavedVideoLists();

  function hasVideo(list: SavedVideoList): boolean {
    return isVideoInList(list, video.videoId);
  }

  function toggleVideo(list: SavedVideoList): void {
    if (hasVideo(list)) {
      removeVideoFromList(list.id, video.videoId);
    } else {
      addVideoToList(list.id, video, channel);
    }
  }

  /** Creates a list with the video already in it, or says why the name was refused. */
  function createListWithVideo(proposedName: string): ListNameResult {
    const result = createList(proposedName);

    if (result.isValid && result.listId) {
      addVideoToList(result.listId, video, channel);
    }

    return result;
  }

  return { lists: library.lists, hasVideo, toggleVideo, createListWithVideo };
}
