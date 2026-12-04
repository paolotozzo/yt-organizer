import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

/** Leaves the app's first screens time to settle before starting the browser engine. */
const PREWARM_DELAY_MILLISECONDS = 3_000;

/**
 * Loads YouTube's player script into the browser cache; it creates no player and shows nothing.
 */
const PREWARM_PAGE_HTML =
  '<!DOCTYPE html><html><body><script src="https://www.youtube.com/iframe_api"></script></body></html>';

/**
 * On a Chromecast, the first video took about 1.5 seconds longer to open because Android had to
 * load the WebView engine. This loads an invisible, pixel-sized WebView shortly after launch, so
 * the engine is loaded (and YouTube's player script cached) when the player opens. It is removed
 * once its page has loaded: a WebView can take the remote's focus, and pressing up from the menu
 * moved the focus into this hidden one, where the remote then did nothing.
 *
 * Skipped in development builds: their JavaScript tooling already takes most of a Chromecast's
 * memory, and the extra renderer process got the app killed at launch.
 */
export function TvWebViewPrewarmer() {
  const [isStarted, setIsStarted] = useState(false);
  const [isWarm, setIsWarm] = useState(false);

  useEffect(() => {
    if (__DEV__) {
      return;
    }

    const timer = setTimeout(() => setIsStarted(true), PREWARM_DELAY_MILLISECONDS);
    return () => clearTimeout(timer);
  }, []);

  if (!isStarted || isWarm) {
    return null;
  }

  return (
    <WebView
      source={{ html: PREWARM_PAGE_HTML, baseUrl: 'https://localhost' }}
      // The wrapper View, not just the WebView inside it, must stay out of the layout.
      containerStyle={styles.hidden}
      style={styles.hidden}
      onLoadEnd={() => setIsWarm(true)}
      focusable={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    />
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
