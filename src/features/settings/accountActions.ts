import { Alert } from 'react-native';

import type { IconName } from '@/components/IconButton';

export type AccountActionCopy = {
  label: string;
  description: string;
  iconName: IconName;
};

export const DISCONNECT_ACCOUNT_ACTION: AccountActionCopy = {
  label: 'Disconnect YouTube account',
  description:
    "Removes VidBento's access to your Google account and deletes your data on all your devices.",
  iconName: 'link-variant-off',
};

export const DELETE_DATA_ACTION: AccountActionCopy = {
  label: 'Delete my data',
  description:
    'Erases your topics, lists and watch progress on all your devices. Nothing changes on YouTube.',
  iconName: 'delete-outline',
};

/** Asks before revoking access, then runs `disconnect`; its error message is shown as is. */
export function confirmDisconnect(disconnect: () => Promise<void>): void {
  Alert.alert(
    'Disconnect your YouTube account?',
    "VidBento loses access to your Google account and signs you out. Your topics, lists, watch progress and settings are deleted from VidBento's cloud and from your devices, and cached data from this device. Your subscriptions, playlists and history on YouTube are not affected.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () => {
          disconnect().catch((error: unknown) => {
            Alert.alert("Couldn't disconnect", describeError(error));
          });
        },
      },
    ],
  );
}

/** Asks before erasing the account's data everywhere, then runs `deleteData`. */
export function confirmDeleteData(deleteData: () => void): void {
  Alert.alert(
    'Delete your data?',
    "Your topics, lists, watch progress and settings are erased from VidBento's cloud and from all your devices, and cached YouTube data from this device. Your subscriptions, playlists and history on YouTube are not affected, and you stay signed in.",
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: deleteData },
    ],
  );
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Please try again.';
}
