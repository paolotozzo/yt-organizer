import type { PropsWithChildren } from 'react';

import { useProAccess } from '../ProAccessProvider';
import { ProScreen } from '../screens/ProScreen';

/**
 * The Google TV app is part of Pro: on Free it shows the Pro screen in place of the app. Its
 * data stays on the TV and comes back as it was with Pro, which reaches the TV by itself.
 */
export function ProGate({ children }: PropsWithChildren) {
  const { access } = useProAccess();
  return access.hasFullAccess ? children : <ProScreen />;
}
