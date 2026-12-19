import type { DeviceSettingsStore } from './deviceSettingsStore';

/** Keeps the device settings apart from anything else the site stores in localStorage. */
const KEY_PREFIX = 'vidbento.deviceSettings.';

/**
 * The web app keeps device settings in localStorage, which is synchronous like the phone's
 * SQLite store, so the first screen is already in the right language.
 */
const localStorageDeviceSettings: DeviceSettingsStore = {
  getItemSync: (key) => window.localStorage.getItem(KEY_PREFIX + key),
  setItemSync: (key, value) => window.localStorage.setItem(KEY_PREFIX + key, value),
  removeItemSync: (key) => window.localStorage.removeItem(KEY_PREFIX + key),
};

export function getDeviceSettingsStore(): DeviceSettingsStore {
  return localStorageDeviceSettings;
}
