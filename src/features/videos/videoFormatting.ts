import { getFormattingLocale, i18n } from '@/i18n/i18n';

const ISO_8601_DURATION_PATTERN =
  /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

/**
 * Converts YouTube's ISO 8601 durations ("PT1H11M11S", "P1DT2H") to seconds. Returns null for
 * anything else, including "P0D", which YouTube uses for live streams.
 */
export function parseIsoDuration(isoDuration: string): number | null {
  const match = ISO_8601_DURATION_PATTERN.exec(isoDuration);

  if (!match) {
    return null;
  }

  const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = match;
  const totalSeconds =
    Number(days) * 86_400 + Number(hours) * 3_600 + Number(minutes) * 60 + Math.floor(Number(seconds));

  return totalSeconds > 0 ? totalSeconds : null;
}

/**
 * 337 -> "5:37", 4271 -> "1:11:11", like YouTube's thumbnail badge. Fractions of a second, as
 * the player reports positions, are dropped.
 */
export function formatDuration(seconds: number): string {
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const paddedSeconds = String(totalSeconds % 60).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${paddedSeconds}`;
  }

  return `${minutes}:${paddedSeconds}`;
}

const COMPACT_UNITS = [
  { size: 1_000_000_000, key: 'common.compactCount.billions' },
  { size: 1_000_000, key: 'common.compactCount.millions' },
  { size: 1_000, key: 'common.compactCount.thousands' },
] as const;

/**
 * 938 -> "938", 938_412 -> "938K", 6_612_000 -> "6.6M", 12_400_000 -> "12M"; in Italian
 * "6,6 Mln". Each language words the units in its translation.
 */
export function formatCompactCount(count: number): string {
  const unit = COMPACT_UNITS.find((candidate) => count >= candidate.size);

  if (!unit) {
    return String(count);
  }

  const scaledCount = count / unit.size;
  // One decimal below 10 ("6.6M"), none above ("12M"), and never a trailing ".0".
  const roundedCount =
    scaledCount < 10 ? Math.floor(scaledCount * 10) / 10 : Math.floor(scaledCount);
  const number = new Intl.NumberFormat(getFormattingLocale(), { maximumFractionDigits: 1 }).format(
    roundedCount,
  );

  return i18n.t(unit.key, { number });
}

/** 2280 -> "38 min", 4800 -> "1 h 20 min", 3600 -> "1 h". Rounded to whole minutes. */
export function formatMinutes(totalSeconds: number): string {
  const totalMinutes = Math.round(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return i18n.t('common.duration.minutes', { minutes });
  }

  return minutes === 0
    ? i18n.t('common.duration.hours', { hours })
    : i18n.t('common.duration.hoursAndMinutes', { hours, minutes });
}
