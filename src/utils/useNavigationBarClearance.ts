import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Bottom padding for a list that scrolls behind the system navigation bar: the app draws edge
 * to edge, so the bar's inset (Android's buttons or gesture handle, iOS's home indicator) plus
 * `spacingAboveBar` keeps the last item clear of it once scrolled to the end.
 */
export function useNavigationBarClearance(spacingAboveBar: number): number {
  const { bottom } = useSafeAreaInsets();
  return bottom + spacingAboveBar;
}
