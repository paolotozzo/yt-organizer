import { jest } from '@jest/globals';

// Tests run in English, whatever the machine's language, and read no stored language setting.
jest.mock('./src/i18n/languagePreference', () => ({
  readLanguagePreference: () => 'en',
  writeLanguagePreference: () => {},
}));

// British English, the clock and date style the tests expect ("10:42", "5 Dec, 10:42").
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-GB', regionCode: 'GB' }],
}));
