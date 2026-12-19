import type { PressableStateCallbackType } from 'react-native';

/**
 * Whether the mouse is over a Pressable, from the state its `style` function gets. Only the
 * web app reports it; on phones and TVs nothing is ever hovered.
 */
export function isHovered(state: PressableStateCallbackType): boolean {
  return (state as { hovered?: boolean }).hovered === true;
}
