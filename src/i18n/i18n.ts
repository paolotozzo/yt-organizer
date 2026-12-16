import { createInstance } from 'i18next';
import { getLocales } from 'expo-localization';
import { AppState } from 'react-native';
import { initReactI18next } from 'react-i18next';

import {
  type LanguagePreference,
  readLanguagePreference,
  writeLanguagePreference,
} from './languagePreference';
import { installPluralRulesFallback } from './pluralRulesFallback';
import { type AppLanguage, FALLBACK_LANGUAGE, getDeviceLanguage } from './languages';
import { resources } from './resources';

/**
 * The app's translations. Imported once, before any screen, from the root layout; code outside
 * React (error messages, sorting labels) reads text with `i18n.t` and components with
 * `useTranslation()`, which also re-renders them when the language changes.
 *
 * Keys are typed (see i18next.d.ts): a key missing from the English files fails typecheck.
 * Text a translation hasn't got yet falls back to English.
 */
export const i18n = createInstance();

let languagePreference: LanguagePreference = readLanguagePreference();
const preferenceListeners = new Set<() => void>();

function resolveLanguage(preference: LanguagePreference): AppLanguage {
  return preference === 'device' ? getDeviceLanguage() : preference;
}

installPluralRulesFallback();

i18n.use(initReactI18next).init({
  resources,
  lng: resolveLanguage(languagePreference),
  fallbackLng: FALLBACK_LANGUAGE,
  // Resources are bundled, so everything is ready the moment this returns.
  initAsync: false,
  interpolation: {
    // React escapes text already.
    escapeValue: false,
  },
  returnNull: false,
});

/** The language the app shows now. */
export function getCurrentLanguage(): AppLanguage {
  return (i18n.resolvedLanguage ?? FALLBACK_LANGUAGE) as AppLanguage;
}

/**
 * The locale for `Intl` formatting of dates and numbers: the device's own (such as en-GB, with
 * its 24-hour clock) when it is in the app's language, otherwise just the app's language.
 */
export function getFormattingLocale(): string {
  const language = getCurrentLanguage();
  const deviceLocale = getLocales().find((locale) => locale.languageCode === language);
  return deviceLocale?.languageTag ?? language;
}


/** The language choice in Settings: the device's language, or one picked for this device. */
export function getLanguagePreference(): LanguagePreference {
  return languagePreference;
}

/** Stores the choice on this device (it is not synced) and switches the app's text at once. */
export function setLanguagePreference(preference: LanguagePreference): void {
  languagePreference = preference;
  writeLanguagePreference(preference);
  void i18n.changeLanguage(resolveLanguage(preference));
  preferenceListeners.forEach((listener) => listener());
}

export function subscribeToLanguagePreference(listener: () => void): () => void {
  preferenceListeners.add(listener);
  return () => preferenceListeners.delete(listener);
}

// The device language can change while the app is in the background (Android's per-app
// language setting among them); follow it when the app comes back.
AppState.addEventListener('change', (state) => {
  if (state !== 'active' || languagePreference !== 'device') {
    return;
  }

  const deviceLanguage = getDeviceLanguage();

  if (deviceLanguage !== getCurrentLanguage()) {
    void i18n.changeLanguage(deviceLanguage);
  }
});
