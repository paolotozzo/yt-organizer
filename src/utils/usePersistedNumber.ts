import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { reportSaveFailure } from '@/features/userData/saveFailureNotice';

type PersistedNumber = {
  value: number;
  /** False until the stored value has been read; `value` is the default until then. */
  isLoaded: boolean;
  setValue: (nextValue: number) => void;
};

/** A numeric setting remembered on this device, such as the daily viewing budget. */
export function usePersistedNumber(storageKey: string, defaultValue: number): PersistedNumber {
  const [value, setStateValue] = useState(defaultValue);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(storageKey)
      .then((storedValue) => {
        const storedNumber = storedValue === null ? Number.NaN : Number(storedValue);

        if (isMounted && Number.isFinite(storedNumber)) {
          setStateValue(storedNumber);
        }
      })
      .catch((error) => console.warn(`Could not read "${storageKey}" from the device`, error))
      .finally(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [storageKey]);

  const setValue = useCallback(
    (nextValue: number) => {
      setStateValue(nextValue);
      AsyncStorage.setItem(storageKey, String(nextValue)).catch((error: unknown) =>
        reportSaveFailure('settings', error),
      );
    },
    [storageKey],
  );

  return { value, isLoaded, setValue };
}
