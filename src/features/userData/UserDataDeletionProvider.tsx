import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { showAlert } from '@/components/appAlert';
import { FullScreenLoader } from '@/components/FullScreenLoader';
import { deleteCloudDataOfAccount } from '@/features/sync/cloudDataDeletion';
import { useCloudSync } from '@/features/sync/CloudSyncProvider';

import { announceDataErased } from './otherTabs';
import { deleteUserData } from './userDataStorage';
import { i18n } from '@/i18n/i18n';

type UserDataDeletionContextValue = {
  /**
   * Erases the account's data from the cloud and from this device; the person stays signed in.
   * The account's other devices clear it too as they see the cloud copy go.
   */
  deleteAllUserData: () => void;
};

type UserDataDeletionProviderProps = PropsWithChildren<{
  /** The signed-in Google user, whose data is erased. */
  userId: string;
}>;

const UserDataDeletionContext = createContext<UserDataDeletionContextValue | null>(null);

/**
 * Delete my data for the signed-in account. Wraps every provider that holds the account's
 * data: they unmount while the data is erased, so none saves it back, then mount again empty.
 * The app opens on its first tab afterwards.
 */
export function UserDataDeletionProvider({ userId, children }: UserDataDeletionProviderProps) {
  const { firebaseUserId } = useCloudSync();
  const [isDeleting, setIsDeleting] = useState(false);
  /** Changes after each deletion, so the providers below start over with empty data. */
  const [dataGeneration, setDataGeneration] = useState(0);

  // Runs once the providers below have unmounted.
  useEffect(() => {
    if (!isDeleting) {
      return;
    }

    // The cloud copy goes first: kept, it would sync back to this device once it is empty.
    deleteCloudDataOfAccount(userId, firebaseUserId)
      .then(() => deleteUserData(userId, 'requestedByUser'))
      .then(announceDataErased)
      .then(showDeletionConfirmation, showDeletionFailure)
      .finally(() => {
        setDataGeneration((generation) => generation + 1);
        setIsDeleting(false);
      });
  }, [firebaseUserId, isDeleting, userId]);

  const deleteAllUserData = useCallback(() => setIsDeleting(true), []);
  const contextValue = useMemo(() => ({ deleteAllUserData }), [deleteAllUserData]);

  return (
    <UserDataDeletionContext.Provider value={contextValue}>
      {isDeleting ? <FullScreenLoader /> : <Fragment key={dataGeneration}>{children}</Fragment>}
    </UserDataDeletionContext.Provider>
  );
}

export function useUserDataDeletion(): UserDataDeletionContextValue {
  const contextValue = useContext(UserDataDeletionContext);

  if (!contextValue) {
    throw new Error('useUserDataDeletion must be used inside a UserDataDeletionProvider.');
  }

  return contextValue;
}

function showDeletionConfirmation(): void {
  showAlert(
    i18n.t('userData.deletedTitle'),
    i18n.t('userData.deletedMessage'),
  );
}

function showDeletionFailure(error: unknown): void {
  console.warn("Could not delete the account's data", error);
  showAlert(i18n.t('userData.deleteFailedTitle'), i18n.t('userData.deleteFailedMessage'));
}
