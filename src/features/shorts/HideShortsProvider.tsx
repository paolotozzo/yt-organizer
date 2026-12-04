import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { usePersistedBoolean } from '@/utils/usePersistedBoolean';

const HIDE_SHORTS_STORAGE_KEY = 'videos:hideShorts';

type HideShortsSetting = {
  isHidingShorts: boolean;
  /** False until the stored choice has been read; Shorts show until then. */
  isLoaded: boolean;
  setIsHidingShorts: (isHidingShorts: boolean) => void;
};

const HideShortsContext = createContext<HideShortsSetting | null>(null);

/**
 * The Hide Shorts choice, remembered on this device and shared by every video list, so turning
 * it on in one place hides Shorts everywhere at once.
 */
export function HideShortsProvider({ children }: { children: ReactNode }) {
  const { value, isLoaded, setValue } = usePersistedBoolean(HIDE_SHORTS_STORAGE_KEY, false);
  const setting = useMemo<HideShortsSetting>(
    () => ({ isHidingShorts: value, isLoaded, setIsHidingShorts: setValue }),
    [isLoaded, setValue, value],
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
