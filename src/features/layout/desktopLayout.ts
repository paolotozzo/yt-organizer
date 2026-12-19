/**
 * How the app lays itself out on a wide screen. Phones and TVs never use the desktop layout;
 * the web app does in a wide browser window (desktopLayout.web.ts).
 */
export type DesktopLayout = {
  /** True in a wide window: side menu instead of tabs, video grids, two-column player. */
  isDesktop: boolean;
  /** The width beside the desktop side menu, where screens are drawn; 0 on phones. */
  contentWidth: number;
};

const PHONE_LAYOUT: DesktopLayout = { isDesktop: false, contentWidth: 0 };

export function useDesktopLayout(): DesktopLayout {
  return PHONE_LAYOUT;
}
