import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';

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
        Alert.alert(title, message);
      }),
    [],
  );

  return null;
}
