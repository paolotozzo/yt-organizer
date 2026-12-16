import { useTranslation } from 'react-i18next';

import { FALLBACK_LANGUAGE, type AppLanguage } from './languages';

/**
 * The language the app shows, re-rendering when it changes. Add it to the dependencies of a
 * memo whose result holds text, so the text is made again in the new language.
 */
export function useAppLanguage(): AppLanguage {
  const { i18n } = useTranslation();
  return (i18n.resolvedLanguage ?? FALLBACK_LANGUAGE) as AppLanguage;
}
