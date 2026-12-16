import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getLanguagePreference,
  setLanguagePreference,
  subscribeToLanguagePreference,
} from './i18n';
import type { LanguagePreference } from './languagePreference';
import { getDeviceLanguage, LANGUAGE_NAMES, SUPPORTED_LANGUAGES } from './languages';

export type LanguageOption = {
  value: LanguagePreference;
  label: string;
};

/** The language choice for the Settings screens, with every option's label. */
export function useLanguageSetting() {
  const { t } = useTranslation();
  const preference = useSyncExternalStore(subscribeToLanguagePreference, getLanguagePreference);
  const options: LanguageOption[] = [
    {
      value: 'device',
      label: t('settings.language.deviceWithName', {
        language: LANGUAGE_NAMES[getDeviceLanguage()],
      }),
    },
    // Each language is named in itself, so it can be found whatever the app shows now.
    ...SUPPORTED_LANGUAGES.map((language) => ({ value: language, label: LANGUAGE_NAMES[language] })),
  ];
  const selected = options.find((option) => option.value === preference) ?? options[0];

  return { preference, options, selected, setPreference: setLanguagePreference };
}
