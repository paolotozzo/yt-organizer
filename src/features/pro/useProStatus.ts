import { useTranslation } from 'react-i18next';

import type { IconName } from '@/components/IconButton';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { countTrialDaysLeft } from './proAccess';
import { useProAccess } from './ProAccessProvider';

type ProStatus = {
  /** Short, for a Settings row, e.g. "Free trial, 3 days left". */
  label: string;
  heading: string;
  detail: string;
  /** Whether the screens should offer Pro (on the web) or say where it is sold. */
  canUpgrade: boolean;
};

/** What Pro adds, shown on the Pro screens; the player stays free in every plan. */
export const PRO_FEATURES: readonly { iconName: IconName; key: ProFeatureKey }[] = [
  { iconName: 'folder-multiple-outline', key: 'topics' },
  { iconName: 'bookmark-multiple-outline', key: 'lists' },
  { iconName: 'timer-outline', key: 'selection' },
  { iconName: 'playlist-plus', key: 'playlists' },
  { iconName: 'cloud-sync-outline', key: 'sync' },
  { iconName: 'television', key: 'tv' },
];

type ProFeatureKey = 'topics' | 'lists' | 'selection' | 'playlists' | 'sync' | 'tv';

/** How the account's plan reads on the Pro screen and in Settings, in the app's language. */
export function useProStatus(): ProStatus {
  const { t } = useTranslation();
  const { access, config } = useProAccess();
  const now = useCurrentTime();

  switch (access.tier) {
    case 'pro':
      return {
        label: t('pro.status.pro'),
        heading: t('pro.heading.pro'),
        detail: t('pro.detail.pro'),
        canUpgrade: false,
      };
    case 'open':
      return {
        label: t('pro.status.open'),
        heading: t('pro.heading.open'),
        detail: t('pro.detail.open'),
        canUpgrade: false,
      };
    case 'trial': {
      const count = access.trialEndsAt
        ? countTrialDaysLeft(access.trialEndsAt, now, config.trialDays)
        : 1;
      return {
        label: t('pro.status.trial', { count }),
        heading: t('pro.heading.trial'),
        detail: t('pro.detail.trial', { count }),
        canUpgrade: true,
      };
    }
    case 'free':
      return {
        label: t('pro.status.free'),
        heading: t('pro.heading.free'),
        detail: t('pro.detail.free'),
        canUpgrade: true,
      };
  }
}
