import { useIsFocused } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type PropsWithChildren,
} from 'react';

import type { TvFocusableView } from '@/components/tv/TvFocusGuide';

/** Handles Back for the open section's screen; returns true when it used the press. */
export type TvScreenBackHandler = () => boolean;

type TvMainTabsFocusContextValue = {
  /** True while the remote's focus is in the side menu. */
  hasMenuFocus: boolean;
  /** The open section's Back handler, asked before Back moves the focus to the menu. */
  screenBackHandlerRef: React.RefObject<TvScreenBackHandler | null>;
  /** The open section's focus area, so the menu can send the focus back into it. */
  openScreenAreaRef: React.RefObject<TvFocusableView | null>;
};

const TvMainTabsFocusContext = createContext<TvMainTabsFocusContextValue | null>(null);

type TvMainTabsFocusProviderProps = PropsWithChildren<TvMainTabsFocusContextValue>;

/** Shares the side menu's focus state with the section screens (see MainTabsLayout.tv.tsx). */
export function TvMainTabsFocusProvider({
  hasMenuFocus,
  screenBackHandlerRef,
  openScreenAreaRef,
  children,
}: TvMainTabsFocusProviderProps) {
  return (
    <TvMainTabsFocusContext.Provider
      value={{
        hasMenuFocus,
        screenBackHandlerRef,
        openScreenAreaRef,
      }}
    >
      {children}
    </TvMainTabsFocusContext.Provider>
  );
}

function useTvMainTabsFocus(): TvMainTabsFocusContextValue {
  const value = useContext(TvMainTabsFocusContext);

  if (!value) {
    throw new Error('TV section screens must be inside MainTabsLayout.');
  }

  return value;
}

/** True while the remote's focus is in the side menu. */
export function useHasTvMenuFocus(): boolean {
  return useTvMainTabsFocus().hasMenuFocus;
}

/**
 * Lets the open section handle Back before the menu does, for a screen with focus areas of its
 * own (Channels steps back from its videos to its channels). The handler is only asked while the
 * section is open; returning false lets Back move the focus to the menu as usual.
 */
export function useTvScreenBackHandler(handler: TvScreenBackHandler): void {
  const { screenBackHandlerRef } = useTvMainTabsFocus();
  const isSectionOpen = useIsFocused();
  const latestHandlerRef = useRef(handler);

  useEffect(() => {
    latestHandlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!isSectionOpen) {
      return;
    }

    const registeredHandler: TvScreenBackHandler = () => latestHandlerRef.current();
    screenBackHandlerRef.current = registeredHandler;

    return () => {
      if (screenBackHandlerRef.current === registeredHandler) {
        screenBackHandlerRef.current = null;
      }
    };
  }, [isSectionOpen, screenBackHandlerRef]);
}

/**
 * A ref callback for a section's focus area: while the section is open, the menu knows its view
 * and can send the focus there when its item is pressed.
 */
export function useOpenScreenAreaRegistration(): (view: TvFocusableView | null) => void {
  const { openScreenAreaRef } = useTvMainTabsFocus();
  const isSectionOpen = useIsFocused();
  const areaViewRef = useRef<TvFocusableView | null>(null);

  useEffect(() => {
    if (!isSectionOpen) {
      return;
    }

    const areaView = areaViewRef.current;
    openScreenAreaRef.current = areaView;

    return () => {
      if (openScreenAreaRef.current === areaView) {
        openScreenAreaRef.current = null;
      }
    };
  }, [isSectionOpen, openScreenAreaRef]);

  return useCallback(
    (view: TvFocusableView | null) => {
      areaViewRef.current = view;

      if (isSectionOpen) {
        openScreenAreaRef.current = view;
      }
    },
    [isSectionOpen, openScreenAreaRef],
  );
}

type TvScreenFirstFocusContextValue = {
  setFirstFocusTarget: (view: TvFocusableView | null) => void;
};

/** Provided by each section's focus area (see TvScreenFocusArea in MainTabsLayout.tv.tsx). */
export const TvScreenFirstFocusContext = createContext<TvScreenFirstFocusContextValue | null>(null);

/**
 * Where the focus lands the first time it enters the section from the menu, e.g. Home's first
 * video. Without one, the focus goes to the section's first control, which can be a button off
 * to the side. Later entries go back to where the focus was last.
 */
export function useTvScreenFirstFocus(target: TvFocusableView | null): void {
  const setFirstFocusTarget = useContext(TvScreenFirstFocusContext)?.setFirstFocusTarget;

  useEffect(() => {
    if (!setFirstFocusTarget) {
      return;
    }

    setFirstFocusTarget(target);
    return () => setFirstFocusTarget(null);
  }, [setFirstFocusTarget, target]);
}
