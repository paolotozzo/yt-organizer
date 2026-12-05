import Constants from 'expo-constants';

/** The version set in app.config.ts, e.g. "1.0.0". */
export function getAppVersion(): string {
  return Constants.expoConfig?.version ?? 'Unknown';
}
