import { getDeviceSettingsStore } from './deviceSettingsStore';
import { type AppLanguage, isAppLanguage } from './languages';

/** "device" follows the device's language; otherwise the language picked in Settings. */
export type LanguagePreference = 'device' | AppLanguage;

const STORAGE_KEY = 'languagePreference';

/*
 * A setting of this device, not of an account: it survives signing out and doesn't sync, since
 * the phone and the TV can be set to different languages. Read synchronously at start, so the
 * first screen is already in the right language.
 */

export function readLanguagePreference(): LanguagePreference {
  try {
    const storedValue = getDeviceSettingsStore().getItemSync(STORAGE_KEY);
    return isAppLanguage(storedValue) ? storedValue : 'device';
  } catch (error) {
    console.warn('Could not read the language setting', error);
    return 'device';
  }
}

export function writeLanguagePreference(preference: LanguagePreference): void {
  try {
    if (preference === 'device') {
      getDeviceSettingsStore().removeItemSync(STORAGE_KEY);
    } else {
      getDeviceSettingsStore().setItemSync(STORAGE_KEY, preference);
    }
  } catch (error) {
    console.warn('Could not save the language setting', error);
  }
}
