const CHANNEL_NAME = 'vidbento.dataErased';

/**
 * Tells the browser's other VidBento tabs that the account's data was erased. They still hold it
 * in memory and would save it back to the storage all tabs share.
 */
export function announceDataErased(): void {
  if (typeof BroadcastChannel === 'undefined') {
    return;
  }

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage('erased');
  channel.close();
}

/** Calls `onErased` when another tab erased the account's data. Returns the unsubscriber. */
export function listenForDataErasedInOtherTabs(onErased: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => {};
  }

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = onErased;
  return () => channel.close();
}
