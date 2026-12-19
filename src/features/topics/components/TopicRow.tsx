import { memo } from 'react';

import { CollectionRow } from '@/components/CollectionRow';
import { IconButton } from '@/components/IconButton';
import type { TopicFolder } from '@/features/folders/folderLibrary';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';

import type { TopicVideo } from '../topicFeed';
import { i18n } from '@/i18n/i18n';

type TopicRowProps = {
  folder: TopicFolder;
  channelCount: number;
  /** Its thumbnail stands for the topic; null while the topic has no suitable video. */
  coverVideo: TopicVideo | null;
  /** Uploads from the last week the user hasn't watched. */
  recentUnwatchedCount: number;
  now: number;
  onPress: (folderId: string) => void;
  onOpenMenu: (folderId: string) => void;
};

/**
 * A topic on the Topics tab: the thumbnail of its newest video stacked like a pile of
 * videos, its name, and how many channels and unwatched recent uploads it has.
 */
export const TopicRow = memo(function TopicRow({
  folder,
  channelCount,
  coverVideo,
  recentUnwatchedCount,
  now,
  onPress,
  onOpenMenu,
}: TopicRowProps) {
  return (
    <CollectionRow
      name={folder.name}
      details={describeTopicDetails(channelCount, recentUnwatchedCount, coverVideo, now)}
      areDetailsHighlighted={recentUnwatchedCount > 0}
      imageUrl={coverVideo?.thumbnailUrl ?? null}
      iconName="folder-play-outline"
      nameIconName={folder.isPinned ? 'pin' : undefined}
      accessibilityHint={i18n.t('topics.openHint')}
      onPress={() => onPress(folder.id)}
      onLongPress={() => onOpenMenu(folder.id)}
    >
      <IconButton
        iconName="dots-vertical"
        accessibilityLabel={i18n.t('topics.optionsFor', { topic: folder.name })}
        onPress={() => onOpenMenu(folder.id)}
      />
    </CollectionRow>
  );
});

/** "12 channels · 3 new this week", or "12 channels · 2 days ago" when nothing is new. */
export function describeTopicDetails(
  channelCount: number,
  recentUnwatchedCount: number,
  coverVideo: TopicVideo | null,
  now: number,
): string {
  const channels = i18n.t('common.channelCount', { count: channelCount });

  if (recentUnwatchedCount > 0) {
    return i18n.t('inbox.tv.withNewThisWeek', { channels, count: recentUnwatchedCount });
  }

  return coverVideo ? `${channels} · ${formatTimeAgo(coverVideo.publishedAt, now)}` : channels;
}
