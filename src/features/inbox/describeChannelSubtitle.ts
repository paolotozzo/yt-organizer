import type { ChannelSortOrder } from '@/features/sorting/channelSorting';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { i18n } from '@/i18n/i18n';

type ChannelSubtitleParts = {
  sortOrder: ChannelSortOrder;
  /** Undefined while the upload has not been checked yet, null when there is none. */
  latestUploadAt: number | null | undefined;
  /** Shown when listing channels from every folder. */
  folderName?: string;
  now: number;
};

/** The line under a channel's title: its folder, plus the latest upload when sorting by it. */
export function describeChannelSubtitle({
  sortOrder,
  latestUploadAt,
  folderName,
  now,
}: ChannelSubtitleParts): string | undefined {
  const parts: string[] = [];

  if (folderName) {
    parts.push(i18n.t('inbox.inTopic', { topic: folderName }));
  }

  if (sortOrder === 'latestUpload' && latestUploadAt !== undefined) {
    parts.push(
      latestUploadAt === null
        ? i18n.t('inbox.noUploads')
        : i18n.t('inbox.uploadedAgo', { time: formatTimeAgo(latestUploadAt, now) }),
    );
  }

  return parts.length > 0 ? parts.join(' · ') : undefined;
}
