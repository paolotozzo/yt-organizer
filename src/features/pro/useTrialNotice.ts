import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { reportSaveFailure } from '@/features/userData/saveFailureNotice';
import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { useProAccess } from './ProAccessProvider';
import { findTrialNotice, type TrialNotice } from './trialNotice';

type TrialNoticeState = {
  notice: TrialNotice | null;
  /** Hides the current notice for good on this device. */
  close: () => void;
};

/** The notice about the trial that Home shows now, with the ones closed before left out. */
export function useTrialNotice(): TrialNoticeState {
  const { session } = useAuth();
  const { access } = useProAccess();
  const now = useCurrentTime();
  const userId = session?.user.id ?? null;
  /** Null until read, so a closed notice doesn't flash at the start. */
  const [closedNotices, setClosedNotices] = useState<readonly string[] | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }

    let isCurrent = true;

    readClosedNotices(userId).then((notices) => {
      if (isCurrent) {
        setClosedNotices(notices);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [userId]);

  const notice = closedNotices ? findTrialNotice(access, closedNotices, now) : null;

  const close = useCallback(() => {
    if (!userId || !notice || !closedNotices) {
      return;
    }

    const nextNotices = [...closedNotices, notice];
    setClosedNotices(nextNotices);
    writeUserDocument('proNotices', userId, JSON.stringify(nextNotices)).catch((error: unknown) =>
      reportSaveFailure('settings', error),
    );
  }, [closedNotices, notice, userId]);

  return { notice, close };
}

async function readClosedNotices(userId: string): Promise<string[]> {
  try {
    const value: unknown = JSON.parse((await readUserDocument('proNotices', userId)) ?? '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch (error) {
    console.warn('Could not read the closed notices', error);
    return [];
  }
}
