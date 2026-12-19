import { useEffect, useRef } from 'react';

import { showAlert } from '@/components/appAlert';
import {
  describeSaveFailure,
  shouldAlertSaveFailure,
  subscribeToSaveFailures,
} from './saveFailureNotice';

/**
 * Tells the person when their data couldn't be saved on the device, at most once every few
 * minutes. Renders nothing; mount it once near the root.
 */
export function SaveFailureAlert() {
  const lastAlertAtRef = useRef<number | null>(null);

  useEffect(
    () =>
      subscribeToSaveFailures((failure) => {
        const now = Date.now();

        if (!shouldAlertSaveFailure(lastAlertAtRef.current, now)) {
          return;
        }

        lastAlertAtRef.current = now;
        const { title, message } = describeSaveFailure(failure);
        showAlert(title, message);
      }),
    [],
  );

  return null;
}
