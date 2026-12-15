import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/v2/scheduler';

initializeApp();

/**
 * Accounts not seen for this long lose their cloud copy. The app records `lastSeenAt` on the
 * account's record each time it connects (see src/features/sync/cloudSyncFirestore.ts in the
 * app), so this only reaches people who stopped using VidBento.
 */
const INACTIVE_ACCOUNT_MAX_AGE_DAYS = 30;
/** Firestore queries are paged so one run never holds too many accounts in memory. */
const ACCOUNTS_PER_PAGE = 100;

/**
 * Daily: deletes the cloud data of accounts inactive for 30 days, record and stores included.
 * The data on their devices is untouched; it syncs up again if they come back.
 */
export const deleteInactiveAccounts = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'Etc/UTC', region: 'europe-west1' },
  async () => {
    const firestore = getFirestore();
    const cutoff = Timestamp.fromMillis(
      Date.now() - INACTIVE_ACCOUNT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000,
    );
    let deletedCount = 0;

    for (;;) {
      const inactiveAccounts = await firestore
        .collection('users')
        .where('lastSeenAt', '<', cutoff)
        .limit(ACCOUNTS_PER_PAGE)
        .get();

      if (inactiveAccounts.empty) {
        break;
      }

      for (const account of inactiveAccounts.docs) {
        await firestore.recursiveDelete(account.ref);
        deletedCount += 1;
      }
    }

    logger.info(`Deleted the cloud data of ${deletedCount} inactive accounts`);
  },
);
