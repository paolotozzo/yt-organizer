import { formatMinutes } from '@/features/videos/videoFormatting';

import type { UnfinishedVideo } from './watchProgress';
import { i18n } from '@/i18n/i18n';

/** "Will Media · 12 min left" */
export function describeUnfinishedVideo({ video, progress }: UnfinishedVideo): string {
  const remainingSeconds = Math.max(0, progress.durationSeconds - progress.positionSeconds);

  return [video.channelTitle, i18n.t('player.timeLeft', { time: formatMinutes(remainingSeconds) })].filter(Boolean).join(' · ');
}
