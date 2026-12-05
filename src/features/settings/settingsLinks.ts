import type { IconName } from '@/components/IconButton';

export const PRIVACY_POLICY_URL = 'https://vidbento.com/privacy/';
/** The address without its scheme, short enough to read on a TV. */
export const PRIVACY_POLICY_DISPLAY_URL = 'vidbento.com/privacy';
export const TERMS_OF_USE_URL = 'https://vidbento.com/terms/';
export const TERMS_OF_USE_DISPLAY_URL = 'vidbento.com/terms';
const DATA_RETENTION_URL = 'https://vidbento.com/data-retention/';
const CONTACT_URL = 'https://vidbento.com/contact/';

export const YOUTUBE_TERMS_OF_SERVICE_URL = 'https://www.youtube.com/t/terms';

/** The YouTube terms address without its scheme, short enough to read on a TV. */
export const YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL = 'youtube.com/t/terms';

/** YouTube's API policies (III.A.2) require a link to Google's privacy policy. */
const GOOGLE_PRIVACY_POLICY_URL = 'https://policies.google.com/privacy';

export type LegalLink = {
  label: string;
  iconName: IconName;
  /** Null until the page is published; the entry then shows as coming soon. */
  url: string | null;
  displayUrl: string | null;
};

/** The policies the app links to, in the order they are listed in Settings. */
export const LEGAL_LINKS: readonly LegalLink[] = [
  {
    label: 'Privacy policy',
    iconName: 'shield-account-outline',
    url: PRIVACY_POLICY_URL,
    displayUrl: PRIVACY_POLICY_DISPLAY_URL,
  },
  {
    label: 'Terms of use',
    iconName: 'file-document-outline',
    url: TERMS_OF_USE_URL,
    displayUrl: TERMS_OF_USE_DISPLAY_URL,
  },
  {
    label: 'Data retention',
    iconName: 'database-clock-outline',
    url: DATA_RETENTION_URL,
    displayUrl: 'vidbento.com/data-retention',
  },
  {
    label: 'YouTube Terms of Service',
    iconName: 'scale-balance',
    url: YOUTUBE_TERMS_OF_SERVICE_URL,
    displayUrl: YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL,
  },
  {
    label: 'Google Privacy Policy',
    iconName: 'google',
    url: GOOGLE_PRIVACY_POLICY_URL,
    displayUrl: 'policies.google.com/privacy',
  },
  {
    label: 'Contact',
    iconName: 'email-outline',
    url: CONTACT_URL,
    displayUrl: 'vidbento.com/contact',
  },
];

export const COMING_SOON_LABEL = 'Coming soon';
