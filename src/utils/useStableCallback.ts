import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * A function that keeps the same identity across renders but always runs the latest `callback`,
 * for event handlers passed to memoized list rows: the rows don't re-render when the handler's
 * inputs change. Only call it from events, never during render.
 */
export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const latestCallbackRef = useRef(callback);

  useLayoutEffect(() => {
    latestCallbackRef.current = callback;
  });

  return useCallback((...args: Args) => latestCallbackRef.current(...args), []);
}
