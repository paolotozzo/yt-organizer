import {
  FieldPath,
  FieldValue,
  getFirestore,
  Timestamp,
  type DocumentReference,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

/**
 * Topics hold YouTube channel ids, which YouTube's policies (III.E.4) let VidBento keep for at most
 * 30 days without checking them again. Each device checks its topics against the subscription
 * list every time it fetches one, so an account seen in the last 30 days has checked ones. The
 * cloud copy of an account not seen for longer loses its channel ids; the topics and their names
 * stay. Accounts not seen for a year lose everything (see `deleteInactiveAccounts`).
 */
export const TOPIC_CHANNEL_MAX_AGE_DAYS = 30;

/**
 * Left on the topics document when its channel ids were removed, until a device brings back the
 * ones it has checked again. The app reads it too: EXPIRED_DATA_REMOVED_FIELD in
 * src/features/sync/cloudDocument.ts.
 */
export const EXPIRED_DATA_REMOVED_FIELD = 'expiredDataRemovedAt';

/** Set on the account's record, so the daily job reads each inactive account's topics once. */
const TOPIC_CHANNELS_REMOVED_FIELD = 'topicChannelsRemovedAt';

const ACCOUNTS_PER_PAGE = 100;

/**
 * Removes the channel ids from the cloud topics of accounts last seen between 30 days and
 * `olderAccountsMaxAgeDays` ago. Returns how many accounts had some removed.
 */
export async function removeTopicChannelsOfInactiveAccounts(
  olderAccountsMaxAgeDays: number,
  now = Date.now(),
): Promise<number> {
  const firestore = getFirestore();
  const newestStaleSeenAt = Timestamp.fromMillis(
    now - TOPIC_CHANNEL_MAX_AGE_DAYS * DAY_MILLISECONDS,
  );
  const oldestSeenAt = Timestamp.fromMillis(now - olderAccountsMaxAgeDays * DAY_MILLISECONDS);
  let removedCount = 0;
  let lastAccount: QueryDocumentSnapshot | undefined;

  for (;;) {
    let query = firestore
      .collection('users')
      .where('lastSeenAt', '<', newestStaleSeenAt)
      .where('lastSeenAt', '>=', oldestSeenAt)
      .orderBy('lastSeenAt')
      .limit(ACCOUNTS_PER_PAGE);

    if (lastAccount) {
      query = query.startAfter(lastAccount);
    }

    const accounts = await query.get();

    if (accounts.empty) {
      break;
    }

    for (const account of accounts.docs) {
      if (!wereTopicChannelsRemovedSinceSeen(account.data())) {
        if (await removeTopicChannels(account.ref, newestStaleSeenAt)) {
          removedCount += 1;
        }
      }
    }

    lastAccount = accounts.docs[accounts.docs.length - 1];
  }

  return removedCount;
}

function wereTopicChannelsRemovedSinceSeen(record: Record<string, unknown>): boolean {
  const removedAt = record[TOPIC_CHANNELS_REMOVED_FIELD];
  const seenAt = record.lastSeenAt;
  return (
    removedAt instanceof Timestamp &&
    seenAt instanceof Timestamp &&
    removedAt.toMillis() >= seenAt.toMillis()
  );
}

/**
 * Empties the channels and pinned channels of every topic of the account, in one transaction
 * with a last look at the account's record, so an account that comes back meanwhile keeps them.
 * True if any were removed.
 */
async function removeTopicChannels(
  account: DocumentReference,
  newestStaleSeenAt: Timestamp,
): Promise<boolean> {
  const firestore = getFirestore();
  const topicsDocument = account.collection('library').doc('topics');

  return firestore.runTransaction(async (transaction) => {
    const [record, topics] = await Promise.all([
      transaction.get(account),
      transaction.get(topicsDocument),
    ]);
    const seenAt = record.get('lastSeenAt');

    if (!(seenAt instanceof Timestamp) || seenAt.toMillis() >= newestStaleSeenAt.toMillis()) {
      return false;
    }

    const updates = topics.exists ? channelRemovals(topics.get('topics')) : [];

    if (updates.length > 0) {
      const [[firstField, firstValue], ...moreUpdates] = updates;
      transaction.update(
        topicsDocument,
        firstField,
        firstValue,
        ...moreUpdates.flat(),
        EXPIRED_DATA_REMOVED_FIELD,
        FieldValue.serverTimestamp(),
      );
    }

    transaction.set(
      account,
      { [TOPIC_CHANNELS_REMOVED_FIELD]: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return updates.length > 0;
  });
}

/** [field, new value] for each topic field that still holds channel ids. */
function channelRemovals(topics: unknown): [FieldPath, unknown][] {
  if (typeof topics !== 'object' || topics === null) {
    return [];
  }

  const removals: [FieldPath, unknown][] = [];

  for (const [topicId, topic] of Object.entries(topics as Record<string, unknown>)) {
    if (typeof topic !== 'object' || topic === null) {
      continue;
    }

    const { channels, pinnedChannelIds } = topic as Record<string, unknown>;

    if (typeof channels === 'object' && channels !== null && Object.keys(channels).length > 0) {
      removals.push([new FieldPath('topics', topicId, 'channels'), {}]);
    }

    if (Array.isArray(pinnedChannelIds) && pinnedChannelIds.length > 0) {
      removals.push([new FieldPath('topics', topicId, 'pinnedChannelIds'), []]);
    }
  }

  return removals;
}
