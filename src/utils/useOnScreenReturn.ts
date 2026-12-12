import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useStableCallback } from './useStableCallback';

/**
 * Calls `onReturn` each time the screen comes back in front, after another tab, TV section or
 * screen was. Not called when the screen first opens, since it loads its data then anyway.
 * Screens stay mounted behind others, so data only checked on mount would never be checked again.
 * The app returning to the foreground is handled for all data at once, see DataRefreshTriggers.
 */
export function useOnScreenReturn(onReturn: () => void): void {
  const runOnReturn = useStableCallback(onReturn);
  const hasOpenedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (hasOpenedRef.current) {
        runOnReturn();
      }

      hasOpenedRef.current = true;
    }, [runOnReturn]),
  );
}
