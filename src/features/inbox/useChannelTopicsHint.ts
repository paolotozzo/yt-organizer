import { useCallback } from 'react';

import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { usePersistedBoolean } from '@/utils/usePersistedBoolean';

export type ChannelTopicsHintState = {
  isVisible: boolean;
  /** Hides the tip for good on this device. */
  dismiss: () => void;
};

/**
 * Whether the one-time tip on putting channels into topics still shows. It waits for the first
 * topic, because until then the first topic guide is in its place.
 */
export function useChannelTopicsHint(): ChannelTopicsHintState {
  const { library, isLibraryLoaded } = useChannelInbox();
  const { value: isSeen, isLoaded, setValue } = usePersistedBoolean(
    'hintSeen:channelTopicsLongPress',
    false,
  );
  const dismiss = useCallback(() => setValue(true), [setValue]);

  return {
    isVisible: isLoaded && !isSeen && isLibraryLoaded && library.folders.length > 0,
    dismiss,
  };
}
