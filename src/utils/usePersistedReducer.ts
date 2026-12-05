import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type Reducer,
} from 'react';
import { AppState } from 'react-native';

import { reportSaveFailure } from '@/features/userData/saveFailureNotice';

type PersistedReducerOptions<State, Action> = {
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
  /**
   * Holds back saves caused by frequent, low-stakes actions (such as playback positions arriving
   * every few seconds) and saves at most once per `delayMs` for them. Any other action, the app
   * going to the background and `flushPendingSave` save at once.
   */
  deferredSave?: {
    delayMs: number;
    isDeferrable: (action: Action) => boolean;
  };
};

type PersistedReducer<State, Action> = {
  state: State;
  isLoaded: boolean;
  dispatch: Dispatch<Action>;
  /** Saves a held-back state now, e.g. when playback pauses or the player closes. Stable. */
  flushPendingSave: () => void;
};

/**
 * A reducer whose state is loaded from storage on mount and saved back after every change
 * (or, with `deferredSave`, at most every few seconds for frequent changes).
 * Callers must wait for `isLoaded` before dispatching changes, otherwise the stored state
 * would overwrite them when it arrives.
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
  deferredSave,
}: PersistedReducerOptions<State, Action>): PersistedReducer<State, Action> {
  const [state, dispatchToReducer] = useReducer(reducer, undefined, createInitialState);
  const [isLoaded, setIsLoaded] = useState(false);
  const restoredStateRef = useRef<State | null>(null);
  const hasLoadFailedRef = useRef(false);
  /** Whether every action since the last save may wait for the deferred save. */
  const isNextSaveDeferrableRef = useRef(true);
  const latestStateRef = useRef(state);
  const pendingSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDeferrableRef = useRef(deferredSave?.isDeferrable);

  useEffect(() => {
    latestStateRef.current = state;
    isDeferrableRef.current = deferredSave?.isDeferrable;
  });

  const dispatch = useCallback<Dispatch<Action>>((action) => {
    if (!isDeferrableRef.current?.(action)) {
      isNextSaveDeferrableRef.current = false;
    }

    dispatchToReducer(action);
  }, []);

  const saveNow = useCallback(
    (stateToSave: State) => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
        pendingSaveTimerRef.current = null;
      }

      isNextSaveDeferrableRef.current = true;
      saveState(storageKey, stateToSave).catch((error: unknown) => {
        reportSaveFailure(description, error);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageKey],
  );

  const flushPendingSave = useCallback(() => {
    if (pendingSaveTimerRef.current) {
      saveNow(latestStateRef.current);
    }
  }, [saveNow]);

  // The app may be killed any time once in the background, so held-back changes are saved first.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState !== 'active') {
        flushPendingSave();
      }
    });

    return () => subscription.remove();
  }, [flushPendingSave]);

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
        dispatchToReducer(createRestoredAction(storedState));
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

  useEffect(() => {
    // Skip the initial empty state and the one just read from storage.
    if (!isLoaded || state === restoredStateRef.current) {
      return;
    }

    if (hasLoadFailedRef.current) {
      reportSaveFailure(description, new Error('The stored state could not be read.'));
      return;
    }

    if (!deferredSave || !isNextSaveDeferrableRef.current) {
      saveNow(state);
      return;
    }

    pendingSaveTimerRef.current ??= setTimeout(() => {
      pendingSaveTimerRef.current = null;
      saveNow(latestStateRef.current);
    }, deferredSave.delayMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, state, storageKey]);

  return { state, isLoaded, dispatch, flushPendingSave };
}
