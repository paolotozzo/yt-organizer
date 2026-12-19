import type { ReactNode } from 'react';

/**
 * Phones and TVs have their own navigation (bottom tabs, TV side menu), so this adds nothing.
 * The web app's version (DesktopShell.web.tsx) adds a side menu in wide windows.
 */
export function DesktopShell({ children }: { children: ReactNode }) {
  return children;
}
