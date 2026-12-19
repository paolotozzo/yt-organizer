import { useWindowDimensions } from 'react-native';

import type { DesktopLayout } from './desktopLayout';
import {
  DESKTOP_MIN_WIDTH,
  DESKTOP_SIDE_MENU_WIDTH,
  DESKTOP_SIDE_PANEL_MIN_CONTENT_WIDTH,
} from './desktopLayoutSizes';

export function useDesktopLayout(): DesktopLayout {
  const { width } = useWindowDimensions();

  if (width < DESKTOP_MIN_WIDTH) {
    return { isDesktop: false, contentWidth: 0, hasRoomForSidePanel: false };
  }

  const contentWidth = width - DESKTOP_SIDE_MENU_WIDTH;
  return {
    isDesktop: true,
    contentWidth,
    hasRoomForSidePanel: contentWidth >= DESKTOP_SIDE_PANEL_MIN_CONTENT_WIDTH,
  };
}
