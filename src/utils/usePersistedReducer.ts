import { useCallback, useEffect, useRef, useState, type Dispatch, type Reducer } from 'react';
import { AppState } from 'react-native';

import { reportSaveFailure } from '@/features/userData/saveFailureNotice';

export type PersistedReducerOptions<State, Action> = {
  /** Identifies the stored state, e.g. the user id; a new key loads that state instead. */
  storageKey: string;
  reducer: Reducer<State, Action>;
  createInitialState: () => State;
  /** The action that replaces the whole state with the one read from storage. */
  createRestoredAction: (storedState: State) => Action;
  loadState: (storageKey: string) => Promise<State>;
  saveState: (storageKey: string, state: State) => Promise<void>;
  /** What the state is to the person, used in warnings and alerts, e.g. "topics". */
  description: string;
  /** Frequent, low-stakes actions that no screen renders for right away; see HeldBackActions. */
  heldBackActions?: HeldBackActions<Action>;
};

/**
 * Actions kept away from `state`, such as the positions a playing video reports every few
 * seconds: rendering every screen that reads the state for each of them stalls a slow device.
 * They change the latest state at once (see `getLatestState`); `state` catches up with the next
 * other action or with `releaseHeldBackActions`.
 */
export type HeldBackActions<Action> = {
  isHeldBack: (action: Action) => boolean;
  /**
   * True for held-back actions that are saved at most once per `saveDelayMs`. The others are
   * saved at once, and so is everything when the app goes to the background.
   */
  canSaveLater: (action: Action) => boolean;
  saveDelayMs: number;
};

export type PersistedReducer<State, Action> = {
  /** What the screens render. It lags behind the held-back actions. */
  state: State;
  isLoaded: boolean;
  dispatch: Dispatch<Action>;
  /** The state with every action applied, held back or not. Stable. */
  getLatestState: () => State;
  /** Calls the listener after every action, held back or not. Stable. */
  subscribeToLatestState: (listener: () => void) => () => void;
  /** Saves the held-back actions and brings `state` up to date. Stable. */
  releaseHeldBackActions: () => void;
};

/**
 * A reducer whose state is loaded from storage on mount and saved back after every change.
 * With `heldBackActions`, frequent changes skip the screens and are saved at most every few
 * seconds. Callers must wait for `isLoaded` before dispatching changes, otherwise the stored
 * state would overwrite them when it arrives.
 *
 * When the stored state can't be read, the empty state is shown but never saved, so a read
 * that fails once doesn't let the next change overwrite the person's real data. Failed saves
 * are reported to the person through `reportSaveFailure`.
 */
export function usePersistedReducer<State, Action>({
  storageKey,
  reducer,
  createInitialState,
  createRestoredAction,
  loadState,
  saveState,
  description,
  heldBackActions,
}: PersistedReducerOptions<State, Action>): PersistedReducer<State, Action> {
  const [state, setState] = useState(createInitialState);
  const [isLoaded, setIsLoaded] = useState(false);
  const isLoadedRef = useRef(false);
  const restoredStateRef = useRef<State | null>(null);
  const hasLoadFailedRef = useRef(false);
  // Every action is applied here as it is dispatched, so held-back actions never get lost
  // between two renders. `state` is a copy of it, made when the screens should see it.
  const latestStateRef = useRef(state);
  const lastSavedStateRef = useRef<State | null>(null);
  const latestStateListenersRef = useRef(new Set<() => void>());
  const pendingSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducerRef = useRef(reducer);
  const heldBackActionsRef = useRef(heldBackActions);

  useEffect(() => {
    reducerRef.current = reducer;
    heldBackActionsRef.current = heldBackActions;
  });

  const saveNow = useCallback(
    (stateToSave: State) => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
        pendingSaveTimerRef.current = null;
      }

      lastSavedStateRef.current = stateToSave;
      saveState(storageKey, stateToSave).catch((error: unknown) => {
        reportSaveFailure(description, error);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageKey],
  );

  const savePendingNow = useCallback(() => {
    if (pendingSaveTimerRef.current) {
      saveNow(latestStateRef.current);
    }
  }, [saveNow]);

  /** Saves the latest state after a held-back action: at once, or with the next delayed save. */
  const saveHeldBackAction = useCallback(
    (canSaveLater: boolean, saveDelayMs: number) => {
      // Before the stored state arrives there is nothing to save: it replaces this one.
      if (!isLoadedRef.current) {
        return;
      }

      if (hasLoadFailedRef.current) {
        reportSaveFailure(description, new Error('The stored state could not be read.'));
        return;
      }

      if (!canSaveLater) {
        saveNow(latestStateRef.current);
        return;
      }

      pendingSaveTimerRef.current ??= setTimeout(() => {
        pendingSaveTimerRef.current = null;
        saveNow(latestStateRef.current);
      }, saveDelayMs);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saveNow],
  );

  /** Applies an action to the latest state and tells its listeners. */
  const applyAction = useCallback((action: Action): State => {
    const nextState = reducerRef.current(latestStateRef.current, action);
    latestStateRef.current = nextState;
    latestStateListenersRef.current.forEach((listener) => listener());
    return nextState;
  }, []);

  const dispatch = useCallback<Dispatch<Action>>(
    (action) => {
      const nextState = applyAction(action);
      const heldBack = heldBackActionsRef.current;

      if (heldBack?.isHeldBack(action)) {
        saveHeldBackAction(heldBack.canSaveLater(action), heldBack.saveDelayMs);
      } else {
        setState(nextState);
      }
    },
    [applyAction, saveHeldBackAction],
  );

  const getLatestState = useCallback(() => latestStateRef.current, []);

  const subscribeToLatestState = useCallback((listener: () => void) => {
    const listeners = latestStateListenersRef.current;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const releaseHeldBackActions = useCallback(() => {
    savePendingNow();
    setState(latestStateRef.current);
  }, [savePendingNow]);

  // The app may be killed any time once in the background, so held-back changes are saved first.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState !== 'active') {
        savePendingNow();
      }
    });

    return () => subscription.remove();
  }, [savePendingNow]);

  // A held-back save is dropped, not flushed, on unmount: signing out or erasing the account's
  // data unmounts the providers, and a late save would write the data back.
  useEffect(
    () => () => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
    },
    [storageKey],
  );

  useEffect(() => {
    let isMounted = true;

    async function restoreState() {
      let storedState = createInitialState();
      let hasLoadFailed = false;

      try {
        storedState = await loadState(storageKey);
      } catch (error) {
        hasLoadFailed = true;
        console.warn(`Could not read the ${description} from the device`, error);
      }

      if (isMounted) {
        hasLoadFailedRef.current = hasLoadFailed;
        restoredStateRef.current = storedState;
        setState(applyAction(createRestoredAction(storedState)));
        isLoadedRef.current = true;
        setIsLoaded(true);
      }
    }

    restoreState();

    return () => {
      isMounted = false;
    };
    // The callbacks describe how to store the state; only a new storage key reloads it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Saves what an action that isn't held back changed, once the screens have it.
  useEffect(() => {
    // Skip the initial empty state, the one just read from storage and one already saved.
    if (
      !isLoaded ||
      state === restoredStateRef.current ||
      state === lastSavedStateRef.current
    ) {
      return;
    }

    if (hasLoadFailedRef.current) {
      reportSaveFailure(description, new Error('The stored state could not be read.'));
      return;
    }

    // The latest state is this one plus any action held back since, which is saved along.
    saveNow(latestStateRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, state, storageKey]);

  return {
    state,
    isLoaded,
    dispatch,
    getLatestState,
    subscribeToLatestState,
    releaseHeldBackActions,
  };
}
