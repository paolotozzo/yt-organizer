import { tvSpacing } from '@/theme/tvTheme';

/** The TV side menu's sizes (see MainTabsLayout.tv.tsx), shared with screens laid out beside it. */
export const TV_MENU_ICON_SIZE = 22;
export const TV_MENU_ITEM_PADDING_HORIZONTAL = 9;
/** A folded item is a square around its icon. */
export const TV_MENU_FOLDED_ITEM_SIZE = TV_MENU_ICON_SIZE + 2 * TV_MENU_ITEM_PADDING_HORIZONTAL;
/** Clear of the TV's overscan, which crops the screen's edges on many sets. */
export const TV_MENU_PADDING_LEFT = tvSpacing.medium + 4;
export const TV_MENU_PADDING_RIGHT = tvSpacing.small;
/** The width the menu takes beside the screens while the focus is in them. */
export const TV_FOLDED_MENU_WIDTH =
  TV_MENU_FOLDED_ITEM_SIZE + TV_MENU_PADDING_LEFT + TV_MENU_PADDING_RIGHT;
export const TV_UNFOLDED_MENU_WIDTH = 188;
