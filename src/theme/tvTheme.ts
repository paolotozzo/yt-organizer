import { colors } from './colors';

/**
 * Sizes for the Google TV app, in density-independent pixels. A 1080p TV is 960 x 540 dp, viewed
 * from across the room, so text is larger than on phones and the focused item must stand out.
 */
export const tvSpacing = {
  /** Google TV's recommended overscan-safe margin around the screen content. */
  screenHorizontal: 48,
  screenVertical: 27,
  small: 8,
  medium: 16,
  large: 24,
} as const;

export const tvFontSizes = {
  caption: 12,
  body: 14,
  title: 18,
  headline: 28,
  display: 40,
} as const;

/**
 * One size for every button, chip and field in a screen's controls, so a toolbar reads as one
 * row. What a control does shows in its shape and fill (an icon for an action, a tinted fill for
 * a selected chip), never in a bigger font.
 */
export const tvControl = {
  height: 36,
  paddingHorizontal: 16,
  gap: 8,
  fontSize: 15,
  fontWeight: '600',
  iconSize: 18,
} as const;

/** How the focused item is marked: an accent outline and a slight zoom. */
export const tvFocus = {
  borderColor: colors.accent,
  borderWidth: 3,
  scale: 1.06,
} as const;
