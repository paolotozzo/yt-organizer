import { afterAll, describe, expect, it } from '@jest/globals';

import { i18n } from './i18n';
import { resources } from './resources';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((flat, [key, value]) => {
    return typeof value === 'string'
      ? { ...flat, [prefix + key]: value }
      : { ...flat, ...flatten(value, `${prefix}${key}.`) };
  }, {});
}

/** {{placeholders}} and <tags>, which a translation must keep as they are. */
function markers(text: string): string[] {
  return [...new Set(text.match(/\{\{\w+\}\}|<\/?\w+>/g) ?? [])].sort();
}

const english = flatten(resources.en.translation as Tree);

/** Languages whose translation is finished; a language joins once all its text is in. */
const FINISHED_LANGUAGES: readonly ('it' | 'es')[] = ['it', 'es'];

describe.each(FINISHED_LANGUAGES)('the %s translation', (language: 'it' | 'es') => {
  const translation = flatten(resources[language].translation as Tree);

  // Italian and Spanish also have a "many" form, for whole millions.
  const expectedKeys = Object.keys(english).flatMap((key) => {
    const plural = key.match(/^(.*)_(one|other)$/);
    return plural ? [`${plural[1]}_one`, `${plural[1]}_many`, `${plural[1]}_other`] : [key];
  });

  it('has every English text, with the plural forms of the language', () => {
    expect(Object.keys(translation).sort()).toEqual([...new Set(expectedKeys)].sort());
  });

  it('keeps the placeholders and tags of the English text', () => {
    const mismatches = Object.keys(translation).filter((key) => {
      const englishKey = key in english ? key : key.replace(/_(one|many|other)$/, '_other');
      const expected = markers(english[englishKey]).join(' ');
      const found = markers(translation[key]).join(' ');
      // The singular may say "one" in words instead of {{count}}.
      const singular = markers(english[englishKey].replaceAll('{{count}}', '')).join(' ');
      return found !== expected && !(key.endsWith('_one') && found === singular);
    });

    expect(mismatches).toEqual([]);
  });
});

describe('Italian plurals', () => {
  afterAll(() => i18n.changeLanguage('en'));

  it('picks the right form for one, several and whole millions', async () => {
    await i18n.changeLanguage('it');
    expect(i18n.t('common.channelCount', { count: 1 })).toBe('1 canale');
    expect(i18n.t('common.channelCount', { count: 3 })).toBe('3 canali');
    expect(i18n.t('common.channelCount', { count: 1_000_000 })).toBe('1000000 canali');
  });
});
