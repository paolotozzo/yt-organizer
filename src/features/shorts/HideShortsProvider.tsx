import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useAccountPreference } from '@/features/preferences/AccountPreferencesProvider';

type HideShortsSetting = {
  isHidingShorts: boolean;
  /** False until the stored choice has been read; Shorts show until then. */
  isLoaded: boolean;
  /** True when the choice was made on this device, false when it came from storage or the cloud. */
  isSetOnThisDevice: boolean;
  setIsHidingShorts: (isHidingShorts: boolean) => void;
};

const HideShortsContext = createContext<HideShortsSetting | null>(null);

/**
 * The Hide Shorts choice, which follows the account to every device, shared by every video list,
 * so turning it on in one place hides Shorts everywhere at once.
 */
export function HideShortsProvider({ children }: { children: ReactNode }) {
  const { value, isLoaded, isSetOnThisDevice, setValue } = useAccountPreference('hideShorts');
  const setting = useMemo<HideShortsSetting>(
    () => ({
      isHidingShorts: value,
      isLoaded,
      isSetOnThisDevice,
      setIsHidingShorts: setValue,
    }),
    [isLoaded, isSetOnThisDevice, setValue, value],
  );

  return <HideShortsContext.Provider value={setting}>{children}</HideShortsContext.Provider>;
}

export function useHideShortsSetting(): HideShortsSetting {
  const setting = useContext(HideShortsContext);

  if (!setting) {
    throw new Error('useHideShortsSetting must be used inside HideShortsProvider');
  }

  return setting;
}
