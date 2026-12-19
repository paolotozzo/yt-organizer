/**
 * Phones and TVs run one copy of the app, so there are no other tabs to tell. The web version is
 * otherTabs.web.ts.
 */
export function announceDataErased(): void {}

/** Calls `onErased` when another tab erased the account's data. Returns the unsubscriber. */
export function listenForDataErasedInOtherTabs(_onErased: () => void): () => void {
  return () => {};
}
