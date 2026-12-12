import { formatMinutes } from '@/features/videos/videoFormatting';

import type { UnfinishedVideo } from './watchProgress';

/** "Will Media · 12 min left" */
export function describeUnfinishedVideo({ video, progress }: UnfinishedVideo): string {
  const remainingSeconds = Math.max(0, progress.durationSeconds - progress.positionSeconds);

  return [video.channelTitle, `${formatMinutes(remainingSeconds)} left`].filter(Boolean).join(' · ');
}
