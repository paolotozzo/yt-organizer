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
import { Alert } from 'react-native';

import { FullScreenLoader } from '@/components/FullScreenLoader';

import { deleteUserData } from './userDataStorage';

type UserDataDeletionContextValue = {
  /** Erases the account's data from the device; the person stays signed in. */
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
  const [isDeleting, setIsDeleting] = useState(false);
  /** Changes after each deletion, so the providers below start over with empty data. */
  const [dataGeneration, setDataGeneration] = useState(0);

  // Runs once the providers below have unmounted.
  useEffect(() => {
    if (!isDeleting) {
      return;
    }

    deleteUserData(userId, 'requestedByUser')
      .then(showDeletionConfirmation, showDeletionFailure)
      .finally(() => {
        setDataGeneration((generation) => generation + 1);
        setIsDeleting(false);
      });
  }, [isDeleting, userId]);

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
  Alert.alert(
    'Your data was deleted',
    'Your topics, lists and watch progress are gone from this device. Nothing changed on YouTube.',
  );
}

function showDeletionFailure(error: unknown): void {
  console.warn("Could not delete the account's data", error);
  Alert.alert("Couldn't delete all your data", 'Please try again.');
}
