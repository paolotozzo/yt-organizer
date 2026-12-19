import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import type { CloudDocumentId } from './cloudSyncAdapter';

/**
 * Which stores this device has already merged with the cloud copy, per Firebase user. Until a
 * store has, its first sync merges both sides (see `mergeForFirstSync`); after that the cloud
 * copy is the reference, so data deleted on another device stays deleted here.
 *
 * It is kept with the account's other data, so Delete my data and Disconnect erase it too and
 * the next sign-in merges again.
 */
type FirstSyncRecord = Record<string, CloudDocumentId[]>;

export async function hasSyncedBefore(
  googleUserId: string,
  firebaseUserId: string,
  documentId: CloudDocumentId,
): Promise<boolean> {
  const record = await readFirstSyncRecord(googleUserId);
  return record[firebaseUserId]?.includes(documentId) ?? false;
}

/** Stores finish their first sync at about the same time; their updates run one at a time. */
let recordUpdates: Promise<void> = Promise.resolve();

export function recordFirstSync(
  googleUserId: string,
  firebaseUserId: string,
  documentId: CloudDocumentId,
): Promise<void> {
  const update = recordUpdates.then(() =>
    addToFirstSyncRecord(googleUserId, firebaseUserId, documentId),
  );
  recordUpdates = update.catch(() => undefined);
  return update;
}

/**
 * Forgets that this device synced with the account's cloud copy, so that when sync resumes
 * (e.g. after buying Pro) every store merges its device copy with the cloud copy again rather
 * than letting the cloud copy, unchanged since, overwrite what changed on the device.
 */
export function forgetFirstSyncs(googleUserId: string, firebaseUserId: string): Promise<void> {
  const update = recordUpdates.then(async () => {
    const record = await readFirstSyncRecord(googleUserId);

    if (record[firebaseUserId]) {
      delete record[firebaseUserId];
      await writeUserDocument('cloudSync', googleUserId, JSON.stringify(record));
    }
  });
  recordUpdates = update.catch(() => undefined);
  return update;
}

async function addToFirstSyncRecord(
  googleUserId: string,
  firebaseUserId: string,
  documentId: CloudDocumentId,
): Promise<void> {
  const record = await readFirstSyncRecord(googleUserId);
  const syncedDocuments = new Set(record[firebaseUserId] ?? []);
  syncedDocuments.add(documentId);
  record[firebaseUserId] = [...syncedDocuments];
  await writeUserDocument('cloudSync', googleUserId, JSON.stringify(record));
}

async function readFirstSyncRecord(googleUserId: string): Promise<FirstSyncRecord> {
  const storedValue = await readUserDocument('cloudSync', googleUserId);

  if (!storedValue) {
    return {};
  }

  try {
    const value: unknown = JSON.parse(storedValue);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as FirstSyncRecord)
      : {};
  } catch {
    return {};
  }
}
