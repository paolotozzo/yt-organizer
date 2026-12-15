import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore';

/** The account stores the app syncs, under users/{uid}; see src/features/sync in the app. */
const ACCOUNT_SUBCOLLECTIONS = ['library', 'deviceChecks'];

/**
 * Deletes an account's synced data and marks its record, the way the app's Delete my data does:
 * its devices see the stores go and, finding the mark, erase their own copies too.
 */
export async function deleteAccountData(account: DocumentReference): Promise<void> {
  const firestore = getFirestore();

  for (const subcollection of ACCOUNT_SUBCOLLECTIONS) {
    await firestore.recursiveDelete(account.collection(subcollection));
  }

  await account.set({ dataDeletedAt: FieldValue.serverTimestamp() }, { merge: true });
}

/** The Firebase records of a Google account, found by the Google user id the app stores. */
export async function findAccountsOfGoogleUser(googleUserId: string): Promise<DocumentReference[]> {
  const accounts = await getFirestore()
    .collection('users')
    .where('googleUserId', '==', googleUserId)
    .get();
  return accounts.docs.map((account) => account.ref);
}
