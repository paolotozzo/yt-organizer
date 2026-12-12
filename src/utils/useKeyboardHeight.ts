import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// iOS announces the keyboard before it animates in; Android only once it is shown.
const SHOW_EVENT = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE_EVENT = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

/** How many points of the screen bottom the on-screen keyboard covers, or 0 when it is hidden. */
export function useKeyboardHeight(): number {
  const [reportedHeight, setReportedHeight] = useState(0);
  const { bottom: navigationBarHeight } = useSafeAreaInsets();

  useEffect(() => {
    const showSubscription = Keyboard.addListener(SHOW_EVENT, (event) =>
      setReportedHeight(event.endCoordinates.height),
    );
    const hideSubscription = Keyboard.addListener(HIDE_EVENT, () => setReportedHeight(0));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  // Android reports the height above the navigation bar, which the keyboard covers as well. iOS
  // reports the whole height.
  return Platform.OS === 'android' && reportedHeight > 0
    ? reportedHeight + navigationBarHeight
    : reportedHeight;
}
