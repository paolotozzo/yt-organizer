import { showAlert } from '@/components/appAlert';
import type { IconName } from '@/components/IconButton';
import { i18n } from '@/i18n/i18n';

export type AccountActionCopy = {
  label: string;
  description: string;
  iconName: IconName;
};

export const DISCONNECT_ACCOUNT_ACTION: AccountActionCopy = {
  get label() {
    return i18n.t('settings.accountActions.disconnect.label');
  },
  get description() {
    return i18n.t('settings.accountActions.disconnect.description');
  },
  iconName: 'link-variant-off',
};

export const DELETE_DATA_ACTION: AccountActionCopy = {
  get label() {
    return i18n.t('settings.accountActions.deleteData.label');
  },
  get description() {
    return i18n.t('settings.accountActions.deleteData.description');
  },
  iconName: 'delete-outline',
};

/** Asks before revoking access, then runs `disconnect`; its error message is shown as is. */
export function confirmDisconnect(disconnect: () => Promise<void>): void {
  showAlert(
    i18n.t('settings.accountActions.disconnect.confirmTitle'),
    i18n.t('settings.accountActions.disconnect.confirmMessage'),
    [
      { text: i18n.t('common.cancel'), style: 'cancel' },
      {
        text: i18n.t('settings.accountActions.disconnect.confirm'),
        style: 'destructive',
        onPress: () => {
          disconnect().catch((error: unknown) => {
            showAlert(i18n.t('settings.accountActions.disconnect.failed'), describeError(error));
          });
        },
      },
    ],
  );
}

/** Asks before clearing the cached YouTube data, then runs `clearCache`. */
export function confirmClearCache(clearCache: () => void): void {
  showAlert(
    i18n.t('settings.clearCache.confirmTitle'),
    i18n.t('settings.clearCache.confirmMessage'),
    [
      { text: i18n.t('common.cancel'), style: 'cancel' },
      { text: i18n.t('settings.clearCache.confirm'), onPress: clearCache },
    ],
  );
}

/** Asks before erasing the account's data everywhere, then runs `deleteData`. */
export function confirmDeleteData(deleteData: () => void): void {
  showAlert(
    i18n.t('settings.accountActions.deleteData.confirmTitle'),
    i18n.t('settings.accountActions.deleteData.confirmMessage'),
    [
      { text: i18n.t('common.cancel'), style: 'cancel' },
      { text: i18n.t('common.delete'), style: 'destructive', onPress: deleteData },
    ],
  );
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : i18n.t('errors.pleaseTryAgain');
}
