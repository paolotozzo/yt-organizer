import { useCallback, useState } from 'react';

import { describeSyncConnectionReport, runSyncConnectionCheck } from './syncConnectionCheck';

type SyncConnectionCheckState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'passed'; summary: string }
  | { status: 'failed'; summary: string };

/** Runs the Phase 0 sync check from Settings and describes the outcome in one line. */
export function useSyncConnectionCheck() {
  const [state, setState] = useState<SyncConnectionCheckState>({ status: 'idle' });

  const runCheck = useCallback(async () => {
    setState({ status: 'running' });

    try {
      const report = await runSyncConnectionCheck();
      setState({ status: 'passed', summary: describeSyncConnectionReport(report) });
    } catch (error) {
      console.warn('The sync connection check failed', error);
      setState({ status: 'failed', summary: describeCheckFailure(error) });
    }
  }, []);

  return {
    isRunning: state.status === 'running',
    statusLabel: STATUS_LABELS[state.status],
    summary: 'summary' in state ? state.summary : null,
    runCheck,
  };
}

const STATUS_LABELS: Record<SyncConnectionCheckState['status'], string> = {
  idle: 'Not run',
  running: 'Checking…',
  passed: 'Passed',
  failed: 'Failed',
};

function describeCheckFailure(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : null;
  const message = error instanceof Error ? error.message : String(error);
  return code ? `Failed (${code}): ${message}` : `Failed: ${message}`;
}
