import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';

import { useStableCallback } from './useStableCallback';

/**
 * Calls `onReturn` each time the person comes back to this screen: the app returns to the
 * foreground with the screen open, or the screen opens again (another tab, TV section or screen
 * was in front). Not called when the screen first opens, since it loads its data then anyway.
 *
 * Screens stay mounted behind others, and a TV app can stay open for days, so data only checked
 * on mount would never be checked again.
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

      const subscription = AppState.addEventListener('change', (appState) => {
        if (appState === 'active') {
          runOnReturn();
        }
      });

      return () => subscription.remove();
    }, [runOnReturn]),
  );
}
