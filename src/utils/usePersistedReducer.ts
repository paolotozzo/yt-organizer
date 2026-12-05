import { useEffect, useReducer, useRef, useState, type Dispatch, type Reducer } from 'react';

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
};

type PersistedReducer<State, Action> = {
  state: State;
  isLoaded: boolean;
  dispatch: Dispatch<Action>;
};

/**
 * A reducer whose state is loaded from storage on mount and saved back after every change.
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
}: PersistedReducerOptions<State, Action>): PersistedReducer<State, Action> {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const [isLoaded, setIsLoaded] = useState(false);
  const restoredStateRef = useRef<State | null>(null);
  const hasLoadFailedRef = useRef(false);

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
        dispatch(createRestoredAction(storedState));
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

    saveState(storageKey, state).catch((error: unknown) => {
      reportSaveFailure(description, error);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, state, storageKey]);

  return { state, isLoaded, dispatch };
}
