import { i18n } from '@/i18n/i18n';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

type TimeUnit = 'year' | 'month' | 'week' | 'day' | 'hour' | 'minute';

const UNITS: readonly { size: number; name: TimeUnit }[] = [
  { size: YEAR, name: 'year' },
  { size: MONTH, name: 'month' },
  { size: WEEK, name: 'week' },
  { size: DAY, name: 'day' },
  { size: HOUR, name: 'hour' },
  { size: MINUTE, name: 'minute' },
];

/** "just now", "5 minutes ago", "1 day ago", "3 weeks ago"... Future times count as now. */
export function formatTimeAgo(time: number, now: number): string {
  const elapsed = now - time;
  const unit = UNITS.find((candidate) => elapsed >= candidate.size);

  if (!unit) {
    return i18n.t('common.timeAgo.justNow');
  }

  const count = Math.floor(elapsed / unit.size);
  return i18n.t(`common.timeAgo.${unit.name}`, { count });
}
