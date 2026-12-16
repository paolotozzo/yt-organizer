import { getLocales } from 'expo-localization';

/**
 * The languages the app is translated into. English is the source language and the fallback
 * for any text a translation doesn't have yet. Keep in step with `supportedLocales` of the
 * expo-localization plugin in app.config.ts.
 */
export const SUPPORTED_LANGUAGES = ['en', 'it', 'es'] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const FALLBACK_LANGUAGE: AppLanguage = 'en';

/** Each language's name in that language, as the language picker shows it. */
export const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  en: 'English',
  it: 'Italiano',
  es: 'Español',
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return SUPPORTED_LANGUAGES.includes(value as AppLanguage);
}

/**
 * The first of the device's preferred languages that the app supports, or English. Android 13+
 * and iOS put the language chosen in the system's per-app language setting first.
 */
export function getDeviceLanguage(): AppLanguage {
  for (const locale of getLocales()) {
    if (isAppLanguage(locale.languageCode)) {
      return locale.languageCode;
    }
  }

  return FALLBACK_LANGUAGE;
}
