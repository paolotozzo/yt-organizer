import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { useCloudSyncedReducer } from '@/utils/useCloudSyncedReducer';

import {
  accountPreferencesReducer,
  DEFAULT_ACCOUNT_PREFERENCES,
  type AccountPreferences,
  type AccountPreferencesAction,
} from './accountPreferences';
import { accountPreferencesCloudAdapter } from './accountPreferencesCloud';
import { loadAccountPreferences, saveAccountPreferences } from './accountPreferencesStorage';

type AccountPreferencesContextValue = {
  preferences: AccountPreferences;
  /** False until the stored preferences have been read; the defaults apply until then. */
  isLoaded: boolean;
  changePreferences: (change: Partial<AccountPreferences>) => void;
  /**
   * The values this device set in this session. A preference whose value differs from the one
   * set here, or that was never set here, came from storage or from another device.
   */
  valuesSetOnThisDevice: Partial<AccountPreferences>;
};

const AccountPreferencesContext = createContext<AccountPreferencesContextValue | null>(null);

function restorePreferences(preferences: AccountPreferences): AccountPreferencesAction {
  return { type: 'preferencesLoaded', preferences };
}

/**
 * The account's preferences (see AccountPreferences), kept on the device and synced with the
 * account's other devices, so Hide Shorts turned on on the phone also applies on the TV.
 */
export function AccountPreferencesProvider({
  userId,
  children,
}: PropsWithChildren<{ userId: string }>) {
  const { state, isLoaded, dispatch } = useCloudSyncedReducer({
    storageKey: userId,
    reducer: accountPreferencesReducer,
    createInitialState: () => DEFAULT_ACCOUNT_PREFERENCES,
    createRestoredAction: restorePreferences,
    loadState: loadAccountPreferences,
    saveState: saveAccountPreferences,
    description: 'settings',
    cloud: accountPreferencesCloudAdapter,
  });

  const [valuesSetOnThisDevice, setValuesSetOnThisDevice] = useState<Partial<AccountPreferences>>(
    {},
  );

  // A change made before the stored preferences arrive would be overwritten by them.
  const changePreferences = useCallback(
    (change: Partial<AccountPreferences>) => {
      if (isLoaded) {
        setValuesSetOnThisDevice((values) => ({ ...values, ...change }));
        dispatch({ type: 'preferencesChanged', change });
      }
    },
    [dispatch, isLoaded],
  );

  const contextValue = useMemo(
    () => ({
      preferences: state,
      isLoaded,
      changePreferences,
      valuesSetOnThisDevice,
    }),
    [changePreferences, isLoaded, state, valuesSetOnThisDevice],
  );

  return (
    <AccountPreferencesContext.Provider value={contextValue}>
      {children}
    </AccountPreferencesContext.Provider>
  );
}

export function useAccountPreferences(): AccountPreferencesContextValue {
  const contextValue = useContext(AccountPreferencesContext);

  if (!contextValue) {
    throw new Error('useAccountPreferences must be used inside an AccountPreferencesProvider.');
  }

  return contextValue;
}

type AccountPreference<Value> = {
  value: Value;
  isLoaded: boolean;
  /** True when this device set the current value, false when it came from storage or the cloud. */
  isSetOnThisDevice: boolean;
  setValue: (value: Value) => void;
};

/** One preference with its setter, shaped like the device settings it replaces. */
export function useAccountPreference<Key extends keyof AccountPreferences>(
  key: Key,
): AccountPreference<AccountPreferences[Key]> {
  const { preferences, isLoaded, changePreferences, valuesSetOnThisDevice } =
    useAccountPreferences();
  const value = preferences[key];
  const isSetOnThisDevice = key in valuesSetOnThisDevice && valuesSetOnThisDevice[key] === value;
  const setValue = useCallback(
    (value: AccountPreferences[Key]) =>
      changePreferences({ [key]: value } as Partial<AccountPreferences>),
    [changePreferences, key],
  );

  return useMemo(
    () => ({ value, isLoaded, isSetOnThisDevice, setValue }),
    [isLoaded, isSetOnThisDevice, setValue, value],
  );
}
