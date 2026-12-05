import { useEffect, useRef } from 'react';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

/**
 * Runs `task` once `isReady` turns true, then again every day while the app stays open (a TV
 * can run for days). The latest `task` is used each time, so it may read current state.
 */
export function useDailyMaintenance(task: () => Promise<void>, isReady: boolean): void {
  const taskRef = useRef(task);

  useEffect(() => {
    taskRef.current = task;
  });

  useEffect(() => {
    if (!isReady) {
      return;
    }

    const runTask = () => {
      taskRef.current().catch((error: unknown) =>
        console.warn('Daily maintenance of stored data failed', error),
      );
    };

    runTask();
    const intervalId = setInterval(runTask, DAY_MILLISECONDS);
    return () => clearInterval(intervalId);
  }, [isReady]);
}
