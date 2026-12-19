import { useWindowDimensions } from 'react-native';

import { useDesktopLayout } from '@/features/layout/desktopLayout';

const WIDE_PRO_MIN_WINDOW_WIDTH = 1024;

/** True when the web app's window is wide enough for the Pro page's two columns. */
export function useWideProLayout(): boolean {
  const { isDesktop } = useDesktopLayout();
  const { width } = useWindowDimensions();
  return isDesktop && width >= WIDE_PRO_MIN_WINDOW_WIDTH;
}
