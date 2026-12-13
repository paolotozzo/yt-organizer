import { useEffect, useMemo, useRef, type RefObject } from 'react';

import type { TvFocusableView } from '@/components/tv/TvFocusGuide';

/** About a sixth of a second at 60 frames per second: ample for a render to reach the screen. */
const MAX_FOCUS_REQUESTS = 10;

type FocusTracking = { onFocus: () => void; onBlur: () => void };

/**
 * Sends the remote's focus to a view each time `shouldHaveFocus` turns true, e.g. when a part of
 * the screen that was hidden and closed to the focus shows again.
 *
 * Android refuses the focus to a view that is hidden, has no size or isn't focusable, and React
 * Native runs a focus request before the changes of the render it came with. A request sent
 * along with the render that opens the view to the focus is therefore lost. So the request is
 * sent on the following frames, until the view reports the focus or a few frames have passed.
 *
 * Pass the returned handlers to the view's onFocus and onBlur.
 */
export function useTvFocusWhen(
  viewRef: RefObject<TvFocusableView | null>,
  shouldHaveFocus: boolean,
): FocusTracking {
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!shouldHaveFocus) {
      return;
    }

    let requestsLeft = MAX_FOCUS_REQUESTS;
    let frame = requestAnimationFrame(function requestFocus() {
      if (isFocusedRef.current || requestsLeft === 0) {
        return;
      }

      requestsLeft -= 1;
      viewRef.current?.requestTVFocus?.();
      frame = requestAnimationFrame(requestFocus);
    });

    return () => cancelAnimationFrame(frame);
  }, [shouldHaveFocus, viewRef]);

  return useMemo(
    () => ({
      onFocus: () => {
        isFocusedRef.current = true;
      },
      onBlur: () => {
        isFocusedRef.current = false;
      },
    }),
    [],
  );
}
