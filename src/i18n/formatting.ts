import { getFormattingLocale } from './i18n';

/**
 * Dates and numbers in the app's language, through `Intl`, so each language gets its own order
 * of day and month, clock style and separators without any translation.
 */

/** "10:42" (or "10:42 AM" where the device uses a 12-hour clock). */
export function formatClockTime(time: number): string {
  return new Intl.DateTimeFormat(getFormattingLocale(), {
    hour: 'numeric',
    minute: '2-digit',
  }).format(time);
}

/** "5 Dec, 10:42" in British English, "5 dic, 10:42" in Italian. */
export function formatDayAndTime(time: number): string {
  return new Intl.DateTimeFormat(getFormattingLocale(), {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(time);
}

/** The clock time for a moment today, otherwise the day and time. */
export function formatTimeOrDay(time: number, now: number): string {
  return new Date(time).toDateString() === new Date(now).toDateString()
    ? formatClockTime(time)
    : formatDayAndTime(time);
}
