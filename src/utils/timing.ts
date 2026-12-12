/** The clock and timers of classes with time-based rules, so tests can replace them. */
export type Timing = {
  now: () => number;
  /** Runs `callback` once after the delay, unless the returned function is called first. */
  schedule: (callback: () => void, delayMilliseconds: number) => () => void;
};

export const systemTiming: Timing = {
  now: () => Date.now(),
  schedule: (callback, delayMilliseconds) => {
    const timer = setTimeout(callback, delayMilliseconds);
    return () => clearTimeout(timer);
  },
};
