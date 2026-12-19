import type { ComponentType } from 'react';

/**
 * Phones and TVs draw screens across their whole width, so the screen is returned as is. The
 * web app's version (withDesktopReadingColumn.web.tsx) centers it in a wide window.
 */
export function withDesktopReadingColumn<Props extends object>(
  Screen: ComponentType<Props>,
): ComponentType<Props> {
  return Screen;
}
