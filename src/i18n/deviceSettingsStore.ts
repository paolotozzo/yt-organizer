import { SQLiteStorage } from 'expo-sqlite/kv-store';

/** Settings of this device rather than of an account, read and written synchronously. */
export type DeviceSettingsStore = {
  getItemSync: (key: string) => string | null;
  setItemSync: (key: string, value: string) => void;
  removeItemSync: (key: string) => void;
};

const DEVICE_SETTINGS_DATABASE_NAME = 'deviceSettings.db';

let deviceSettings: SQLiteStorage | null = null;

/** Opened on first use, so importing this module never touches the disk. */
export function getDeviceSettingsStore(): DeviceSettingsStore {
  deviceSettings ??= new SQLiteStorage(DEVICE_SETTINGS_DATABASE_NAME);
  return deviceSettings;
}
