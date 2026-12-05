import type { IconName } from '@/components/IconButton';

export const YOUTUBE_TERMS_OF_SERVICE_URL = 'https://www.youtube.com/t/terms';

/** The YouTube terms address without its scheme, short enough to read on a TV. */
export const YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL = 'youtube.com/t/terms';

export type LegalLink = {
  label: string;
  iconName: IconName;
  /** Null until the page is published; the entry then shows as coming soon. */
  url: string | null;
  displayUrl: string | null;
};

/** The policies the app links to, in the order they are listed in Settings. */
export const LEGAL_LINKS: readonly LegalLink[] = [
  { label: 'Privacy policy', iconName: 'shield-account-outline', url: null, displayUrl: null },
  { label: 'Terms of use', iconName: 'file-document-outline', url: null, displayUrl: null },
  {
    label: 'YouTube Terms of Service',
    iconName: 'scale-balance',
    url: YOUTUBE_TERMS_OF_SERVICE_URL,
    displayUrl: YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL,
  },
  { label: 'Contact', iconName: 'email-outline', url: null, displayUrl: null },
];

export type UpcomingAccountAction = {
  label: string;
  description: string;
  iconName: IconName;
};

/** Account actions that are listed already but not available yet. */
export const UPCOMING_ACCOUNT_ACTIONS: readonly UpcomingAccountAction[] = [
  {
    label: 'Disconnect YouTube account',
    description: "Removes Channel Desk's access to your Google account.",
    iconName: 'link-variant-off',
  },
  {
    label: 'Delete my data',
    description: 'Erases your topics, lists and watch history.',
    iconName: 'delete-outline',
  },
];

export const COMING_SOON_LABEL = 'Coming soon';
