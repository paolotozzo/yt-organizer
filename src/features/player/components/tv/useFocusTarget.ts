import { useCallback, useState, type ComponentRef } from 'react';
import { findNodeHandle, type View } from 'react-native';

export type FocusTargetRef = (view: ComponentRef<typeof View> | null) => void;

/**
 * A view's native tag for the nextFocus* props, once the view is mounted. Returns the tag and a
 * ref callback to attach to the view. The callback is stable, so React calls it only when the
 * view mounts or unmounts, never with null on an ordinary re-render, which would lose the tag.
 */
export function useFocusTarget(): [number | undefined, FocusTargetRef] {
  const [tag, setTag] = useState<number | undefined>(undefined);
  const setView = useCallback<FocusTargetRef>((view) => {
    setTag(view ? (findNodeHandle(view) ?? undefined) : undefined);
  }, []);
  return [tag, setView];
}
