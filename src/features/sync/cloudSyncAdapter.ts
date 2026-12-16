import type { CloudDocument } from './cloudDocument';

/**
 * The synced stores, each kept in Firestore as one document under users/{uid}/library. One
 * document per store keeps reads to a handful per app start, and its maps are merged key by key,
 * so devices editing different entries never overwrite each other.
 */
export const CLOUD_DOCUMENT_IDS = {
  topics: 'topics',
  savedLists: 'savedLists',
  watchProgress: 'watchProgress',
  todayPlan: 'todayPlan',
  queueHistory: 'queueHistory',
  preferences: 'preferences',
} as const;

export type CloudDocumentId = (typeof CLOUD_DOCUMENT_IDS)[keyof typeof CLOUD_DOCUMENT_IDS];

/** How one store's state maps to its cloud document and back. */
export type CloudSyncAdapter<State, Action> = {
  documentId: CloudDocumentId;
  /** The part of the state that syncs, without YouTube's details, which each device fetches. */
  toDocument: (state: State) => CloudDocument;
  /**
   * The cloud document as the app understands it: malformed values and tombstones are left out.
   * `data` is undefined when the document doesn't exist yet, which reads as the empty store.
   */
  readDocument: (data: unknown) => CloudDocument;
  /** The state for a cloud document, taking YouTube's details from the local state. */
  fromDocument: (document: CloudDocument, localState: State) => State;
  /**
   * Combines what this device kept before it synced with what is already in the cloud, the
   * first time this device syncs the store, so neither side's data is lost.
   */
  mergeForFirstSync: (localDocument: CloudDocument, cloudDocument: CloudDocument) => CloudDocument;
  /** See `diffCloudDocuments`. */
  isTombstonedPath?: (path: readonly string[]) => boolean;
  /**
   * True when a change removes so much that it more likely comes from an incomplete answer from
   * YouTube than from the person; it is then undone instead of synced to every device.
   */
  isSuspiciousChange?: (action: Action, previousState: State, nextState: State) => boolean;
  /**
   * The action that checks the store's YouTube data again, e.g. topics against a fresh
   * subscription list. Stores that have one get back what the daily cleanup removed from the
   * cloud as expired (see EXPIRED_DATA_REMOVED_FIELD), once this device has checked its own copy.
   */
  isRecheckAction?: (action: Action) => boolean;
};
