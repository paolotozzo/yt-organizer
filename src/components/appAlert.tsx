import { Alert, type AlertButton } from 'react-native';

/**
 * Asks or tells the user something in a small dialog with up to a few buttons: the system's
 * own alert on phones and TVs. The web has no such alert (React Native's does nothing there),
 * so the web app draws its own (appAlert.web.tsx). Both files end in .tsx on purpose: Metro
 * tries a file's ending before its platform, so "appAlert.ts" would win over the web file.
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  Alert.alert(title, message, buttons);
}

/** Phones and TVs show the system's alert, so there is nothing to mount. */
export function AppAlertHost() {
  return null;
}
