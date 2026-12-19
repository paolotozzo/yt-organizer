import type { PropsWithChildren } from 'react';

/**
 * Phones and the web show every screen on every plan; the Free limits apply inside them. (On
 * Google TV, ProGate.tv.tsx shows the Pro screen in place of the app on Free.)
 */
export function ProGate({ children }: PropsWithChildren) {
  return children;
}
