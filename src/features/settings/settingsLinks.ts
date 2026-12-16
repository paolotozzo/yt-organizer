import type { IconName } from '@/components/IconButton';
import { i18n } from '@/i18n/i18n';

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
  readonly label: string;
  iconName: IconName;
  /** Null until the page is published; the entry then shows as coming soon. */
  url: string | null;
  displayUrl: string | null;
};

/** The policies the app links to, in the order they are listed in Settings. */
export const LEGAL_LINKS: readonly LegalLink[] = [
  {
    get label() {
      return i18n.t('settings.legal.privacyPolicy');
    },
    iconName: 'shield-account-outline',
    url: PRIVACY_POLICY_URL,
    displayUrl: PRIVACY_POLICY_DISPLAY_URL,
  },
  {
    get label() {
      return i18n.t('settings.legal.termsOfUse');
    },
    iconName: 'file-document-outline',
    url: TERMS_OF_USE_URL,
    displayUrl: TERMS_OF_USE_DISPLAY_URL,
  },
  {
    get label() {
      return i18n.t('settings.legal.dataRetention');
    },
    iconName: 'database-clock-outline',
    url: DATA_RETENTION_URL,
    displayUrl: 'vidbento.com/data-retention',
  },
  {
    get label() {
      return i18n.t('settings.legal.youtubeTerms');
    },
    iconName: 'scale-balance',
    url: YOUTUBE_TERMS_OF_SERVICE_URL,
    displayUrl: YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL,
  },
  {
    get label() {
      return i18n.t('settings.legal.googlePrivacy');
    },
    iconName: 'google',
    url: GOOGLE_PRIVACY_POLICY_URL,
    displayUrl: 'policies.google.com/privacy',
  },
  {
    get label() {
      return i18n.t('settings.legal.contact');
    },
    iconName: 'email-outline',
    url: CONTACT_URL,
    displayUrl: 'vidbento.com/contact',
  },
];


