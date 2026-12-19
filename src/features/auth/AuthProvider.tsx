import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { forgetUncheckedTopicChannels } from '@/features/folders/topicChannelRetention';
import { useOnBackOnline } from '@/features/network/networkStatus';
import { deleteCloudDataOfAccount } from '@/features/sync/cloudDataDeletion';
import { loadCloudBackend } from '@/features/sync/cloudBackend';
import {
  clearEndedAccess,
  eraseDataOfAccountsDueForErasure,
  recordEndedAccess,
} from '@/features/userData/endedAccessErasure';
import {
  deleteUserData,
  readRememberedSignedInUser,
  rememberSignedInUser,
} from '@/features/userData/userDataStorage';
import {
  startTrackingQuotaBudget,
  stopTrackingQuotaBudget,
} from '@/features/youtube/quotaBudgetTracker';
import { setUnauthorizedResponseListener } from '@/features/youtube/youtubeApiClient';
import { blockCacheWrites } from '@/features/youtube/youtubeDataCache';

import {
  GoogleAccessRevokedError,
  type AuthSession,
  type DeviceCodePrompt,
  type RestoredSessionResult,
} from './authSession';
import {
  checkGoogleAccessRevoked,
  configureGoogleSignIn,
  confirmGoogleAccessRevoked,
  disconnectGoogleAccount,
  getGoogleAccessToken,
  GoogleAuthError,
  restorePreviousGoogleSession,
  signInWithGoogle,
  signOutOfGoogle,
} from './googleAuthClient';
import { announceDataErased, listenForDataErasedInOtherTabs } from '@/features/userData/otherTabs';
import { i18n } from '@/i18n/i18n';

/** `erasingData`: access ended, and the account's data is being deleted from the device. */
type AuthStatus = 'restoring' | 'signedOut' | 'signingIn' | 'signedIn' | 'erasingData';

type AuthContextValue = {
  status: AuthStatus;
  session: AuthSession | null;
  errorMessage: string | null;
  /** On TV, the code to enter on a phone while a sign-in waits for approval. Always null on phones. */
  deviceCodePrompt: DeviceCodePrompt | null;
  signIn: () => Promise<void>;
  cancelSignIn: () => void;
  /** Signs out and keeps the account's data on the device for its next sign-in. */
  signOut: () => Promise<void>;
  /**
   * Revokes the app's access to the Google account, signs out and deletes the account's data
   * from the device. Throws a GoogleAuthError, keeping the person signed in, when Google
   * can't be reached.
   */
  disconnect: () => Promise<void>;
  getAccessToken: () => Promise<string>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deviceCodePrompt, setDeviceCodePrompt] = useState<DeviceCodePrompt | null>(null);
  /** The account whose data is deleted while the status is `erasingData`. */
  const [userIdToErase, setUserIdToErase] = useState<string | null>(null);
  const signInAbortControllerRef = useRef<AbortController | null>(null);
  /** Called once `erasingData` has unmounted the account's screens and the stores under them. */
  const onScreensUnmountedRef = useRef<(() => void) | null>(null);

  const startSession = useCallback((newSession: AuthSession) => {
    rememberSignedInUser(newSession.user.id);
    clearEndedAccess(newSession.user.id);
    setSession(newSession);
    setStatus('signedIn');
  }, []);

  /** Ends the session; the data is deleted once the account's screens have unmounted. */
  const endSessionAndEraseData = useCallback((userId: string | null) => {
    setSession(null);
    setUserIdToErase(userId);
    setStatus(userId ? 'erasingData' : 'signedOut');
  }, []);

  /**
   * Google stopped accepting the sign-in: it expired or the person removed VidBento's access,
   * which the app can't tell apart. The data stays for a sign-in again, and is erased at a
   * later start if none comes within the grace period (see endedAccessErasure).
   */
  const endSessionKeepingData = useCallback((userId: string | null) => {
    if (userId) {
      // Late YouTube answers stay uncached until the account signs in again.
      blockCacheWrites(userId);
      recordEndedAccess(userId);
    }

    signOutOfCloudSyncQuietly();

    setErrorMessage(i18n.t('auth.accessEnded'));
    setSession(null);
    setStatus('signedOut');
  }, []);

  const signedInUserId = session?.user.id ?? null;

  const handleAccessRevoked = useCallback(() => {
    if (signedInUserId) {
      endSessionKeepingData(signedInUserId);
    }
  }, [endSessionKeepingData, signedInUserId]);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      configureGoogleSignIn();
      const result = await restorePreviousGoogleSession();

      if (isMounted) {
        await applyRestoredSession(result);
      }
    }

    async function applyRestoredSession(result: RestoredSessionResult) {
      const signedInUserId = result.status === 'signedIn' ? result.session.user.id : null;
      // Before any topic screen can mount, so none saves the channels back.
      await eraseDataOfAccountsDueForErasure({ signedInUserId });
      await forgetUncheckedTopicChannels({ signedInUserId });

      if (!isMounted) {
        return;
      }

      if (result.status === 'signedIn') {
        startSession(result.session);
      } else if (result.status === 'accessRevoked') {
        endSessionKeepingData(await readRememberedSignedInUser());
      } else {
        setStatus('signedOut');
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [endSessionKeepingData, startSession]);

  // A launch without network keeps the session from the device; renew it with Google once the
  // network is back, which also catches access revoked in the meantime.
  useOnBackOnline(() => {
    checkGoogleAccessRevoked().then((isRevoked) => {
      if (isRevoked) {
        handleAccessRevoked();
      }
    });
  }, status === 'signedIn');

  // Counts the account's YouTube units against its daily budget while it is signed in.
  useEffect(() => {
    if (!signedInUserId) {
      return;
    }

    startTrackingQuotaBudget(signedInUserId);
    return stopTrackingQuotaBudget;
  }, [signedInUserId]);

  // Runs after the `erasingData` status has unmounted every screen showing the account's data.
  useEffect(() => {
    if (status !== 'erasingData' || !userIdToErase) {
      return;
    }

    deleteUserData(userIdToErase, 'accessEnded')
      .then(announceDataErased)
      .catch((error: unknown) => {
        console.warn("Could not delete the account's data from the device", error);
      })
      .finally(() => {
        setUserIdToErase(null);
        setStatus('signedOut');
      });
  }, [status, userIdToErase]);

  // Runs after the screens' own cleanup: a parent's effects come after its children's.
  useEffect(() => {
    if (status === 'erasingData') {
      onScreensUnmountedRef.current?.();
      onScreensUnmountedRef.current = null;
    }
  }, [status]);

  // This tab still holds the data another tab erased; starting over lets go of it.
  useEffect(() => listenForDataErasedInOtherTabs(() => window.location.reload()), []);

  // YouTube rejecting a token may mean the person revoked access on their Google account.
  useEffect(() => {
    if (status !== 'signedIn') {
      return;
    }

    let isCheckingAccess = false;

    setUnauthorizedResponseListener((rejectedAccessToken) => {
      if (isCheckingAccess) {
        return;
      }

      isCheckingAccess = true;
      confirmGoogleAccessRevoked(rejectedAccessToken)
        .then((isRevoked) => {
          if (isRevoked) {
            handleAccessRevoked();
          }
        })
        .finally(() => {
          isCheckingAccess = false;
        });
    });

    return () => setUnauthorizedResponseListener(null);
  }, [handleAccessRevoked, status]);

  const signIn = useCallback(async () => {
    signInAbortControllerRef.current?.abort();
    const abortController = new AbortController();
    signInAbortControllerRef.current = abortController;
    setErrorMessage(null);
    setStatus('signingIn');

    try {
      const result = await signInWithGoogle({
        onDeviceCode: setDeviceCodePrompt,
        signal: abortController.signal,
      });

      if (abortController.signal.aborted) {
        return;
      }

      if (result.status === 'signedIn') {
        startSession(result.session);
      } else {
        setStatus('signedOut');
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        setErrorMessage(describeError(error));
        setStatus('signedOut');
      }
    } finally {
      if (signInAbortControllerRef.current === abortController) {
        signInAbortControllerRef.current = null;
        setDeviceCodePrompt(null);
      }
    }
  }, [startSession]);

  const cancelSignIn = useCallback(() => {
    signInAbortControllerRef.current?.abort();
    signInAbortControllerRef.current = null;
    setDeviceCodePrompt(null);
    setStatus('signedOut');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await signOutOfGoogle();
    } finally {
      await signOutOfCloudSyncQuietly();
      setSession(null);
      setStatus('signedOut');
    }
  }, []);

  const disconnect = useCallback(async () => {
    // The stores stop syncing first, so none uploads the data again as the cloud copy goes.
    await new Promise<void>((resolve) => {
      onScreensUnmountedRef.current = resolve;
      setStatus('erasingData');
    });

    try {
      if (signedInUserId) {
        // While the account can still reach its cloud copy, which it can't once disconnected.
        await deleteCloudDataOfAccount(signedInUserId, null);
      }

      await disconnectGoogleAccount();
    } catch (error) {
      setStatus('signedIn');
      throw error;
    }

    await signOutOfCloudSyncQuietly();
    setErrorMessage(null);
    endSessionAndEraseData(signedInUserId);
  }, [endSessionAndEraseData, signedInUserId]);

  const getAccessToken = useCallback(async () => {
    try {
      return await getGoogleAccessToken();
    } catch (error) {
      if (error instanceof GoogleAccessRevokedError) {
        handleAccessRevoked();
      }

      throw error;
    }
  }, [handleAccessRevoked]);

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      errorMessage,
      deviceCodePrompt,
      signIn,
      cancelSignIn,
      signOut,
      disconnect,
      getAccessToken,
    }),
    [
      status,
      session,
      errorMessage,
      deviceCodePrompt,
      signIn,
      cancelSignIn,
      signOut,
      disconnect,
      getAccessToken,
    ],
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const contextValue = useContext(AuthContext);

  if (!contextValue) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }

  return contextValue;
}

function describeError(error: unknown): string {
  if (error instanceof GoogleAuthError || error instanceof GoogleAccessRevokedError) {
    return error.message;
  }

  return i18n.t('auth.errors.generic');
}

/** Signs out of cloud sync, loading its code first on the web; never throws. */
async function signOutOfCloudSyncQuietly(): Promise<void> {
  try {
    const backend = await loadCloudBackend();
    await backend.signOutOfFirebaseQuietly();
  } catch (error) {
    console.warn('Could not sign out of cloud sync', error);
  }
}
