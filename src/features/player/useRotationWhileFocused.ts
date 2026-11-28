import * as ScreenOrientation from 'expo-screen-orientation';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

/**
 * Lets the phone rotate while this screen is in front, following the system's auto-rotate
 * setting, and returns to portrait when the user leaves it. The rest of the app stays
 * portrait, as set in app.config.
 */
export function useRotationWhileFocused() {
  useFocusEffect(
    useCallback(() => {
      runOrientationChange(() => ScreenOrientation.unlockAsync());

      return () => {
        runOrientationChange(() =>
          ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP),
        );
      };
    }, []),
  );
}

function runOrientationChange(changeOrientation: () => Promise<void>) {
  changeOrientation().catch((error: unknown) => {
    console.warn('Could not change the screen orientation', error);
  });
}
