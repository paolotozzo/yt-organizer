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
 * start the WebView engine and its renderer process. This keeps an invisible, pixel-sized WebView
 * alive from shortly after launch, so the engine is already running (and YouTube's player script
 * cached) when the player opens.
 *
 * Skipped in development builds: their JavaScript tooling already takes most of a Chromecast's
 * memory, and the extra renderer process got the app killed at launch.
 */
export function TvWebViewPrewarmer() {
  const [isStarted, setIsStarted] = useState(false);

  useEffect(() => {
    if (__DEV__) {
      return;
    }

    const timer = setTimeout(() => setIsStarted(true), PREWARM_DELAY_MILLISECONDS);
    return () => clearTimeout(timer);
  }, []);

  if (!isStarted) {
    return null;
  }

  return (
    <WebView
      source={{ html: PREWARM_PAGE_HTML, baseUrl: 'https://localhost' }}
      // The wrapper View, not just the WebView inside it, must stay out of the layout.
      containerStyle={styles.hidden}
      style={styles.hidden}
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
