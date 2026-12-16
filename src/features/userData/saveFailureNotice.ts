import { i18n } from '@/i18n/i18n';

/**
 * Saving the user's own data (topics, lists, progress, settings) can fail, for example when
 * the device is out of space. The failure must reach the person instead of a console warning,
 * because their latest changes are lost once the app closes. Stores report failures here;
 * SaveFailureAlert shows them.
 */

export type SaveFailure = {
  /** What could not be saved, e.g. "topics"; read in "Your topics couldn't be saved". */
  dataDescription: string;
};

type SaveFailureListener = (failure: SaveFailure) => void;

/** After one alert, further failures stay quiet this long, so a burst of saves shows one. */
export const SAVE_FAILURE_ALERT_PAUSE_MILLISECONDS = 5 * 60 * 1000;

const listeners = new Set<SaveFailureListener>();

export function reportSaveFailure(dataDescription: string, error: unknown): void {
  console.warn(`Could not save the ${dataDescription} on the device`, error);
  listeners.forEach((listener) => listener({ dataDescription }));
}

/** Calls the listener on every reported failure; returns the function that stops it. */
export function subscribeToSaveFailures(listener: SaveFailureListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether a failure at `now` deserves an alert, given when the last one was shown. */
export function shouldAlertSaveFailure(lastAlertAt: number | null, now: number): boolean {
  return lastAlertAt === null || now - lastAlertAt >= SAVE_FAILURE_ALERT_PAUSE_MILLISECONDS;
}

/**
 * The alert names no data: which store failed (`dataDescription`) goes to the log, since its
 * English name doesn't fit into the translated sentence.
 */
export function describeSaveFailure(_failure: SaveFailure): {
  title: string;
  message: string;
} {
  return {
    title: i18n.t('userData.saveFailedTitle'),
    message: i18n.t('userData.saveFailedMessage'),
  };
}
