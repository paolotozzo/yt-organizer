import * as WebBrowser from 'expo-web-browser';

import { colors } from '@/theme/colors';

/** Opens a web page in an in-app browser sheet, so closing it comes straight back to the app. */
export function openWebPage(url: string) {
  WebBrowser.openBrowserAsync(url, {
    controlsColor: colors.accent,
    toolbarColor: colors.background,
  }).catch((error: unknown) => console.warn(`Could not open ${url}`, error));
}
