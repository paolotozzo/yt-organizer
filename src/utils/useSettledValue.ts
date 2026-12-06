import { useCallback, useEffect, useRef, useState } from 'react';

export type SettledValue<Value> = {
  /** The value once it has stayed the same for the delay. */
  settledValue: Value;
  /** Takes the current value at once, without waiting for the delay. */
  settleNow: () => void;
};

/**
 * Follows a quickly changing value only once it rests, such as the item under the remote's
 * focus, so work tied to it (loading a preview) skips the items passed on the way.
 */
export function useSettledValue<Value>(
  value: Value,
  delayMilliseconds: number,
): SettledValue<Value> {
  const [settledValue, setSettledValue] = useState(value);
  const latestValueRef = useRef(value);

  useEffect(() => {
    latestValueRef.current = value;

    if (Object.is(value, settledValue)) {
      return;
    }

    const timeoutId = setTimeout(() => setSettledValue(value), delayMilliseconds);
    return () => clearTimeout(timeoutId);
  }, [delayMilliseconds, settledValue, value]);

  const settleNow = useCallback(() => setSettledValue(latestValueRef.current), []);

  return { settledValue, settleNow };
}
