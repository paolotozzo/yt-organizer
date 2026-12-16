/**
 * i18next picks "1 channel" or "5 channels" with `Intl.PluralRules`. Hermes doesn't have it on
 * every platform and version, and without it every count would read as plural. This stands in
 * with the CLDR cardinal rules of the app's languages, for whole numbers, which is all the app
 * counts. Where the engine has `Intl.PluralRules`, it is left alone.
 *
 * Italian and Spanish have a "many" form for whole millions ("1 millón de vistas"): their
 * translations need `_many` keys wherever a count can reach a million.
 */
type PluralCategory = 'one' | 'many' | 'other';

const MILLION = 1_000_000;

function selectCategory(language: string, count: number): PluralCategory {
  if (Math.abs(count) === 1) {
    return 'one';
  }

  const usesMany = language === 'it' || language === 'es';
  return usesMany && count !== 0 && Number.isInteger(count) && count % MILLION === 0
    ? 'many'
    : 'other';
}

class FallbackPluralRules {
  private readonly language: string;

  constructor(locale?: string | string[]) {
    const firstLocale = Array.isArray(locale) ? locale[0] : locale;
    this.language = (firstLocale ?? 'en').split(/[-_]/)[0].toLowerCase();
  }

  select(count: number): PluralCategory {
    return selectCategory(this.language, count);
  }

  resolvedOptions(): { locale: string; pluralCategories: PluralCategory[] } {
    const pluralCategories: PluralCategory[] =
      this.language === 'it' || this.language === 'es' ? ['one', 'many', 'other'] : ['one', 'other'];
    return { locale: this.language, pluralCategories };
  }
}

export function installPluralRulesFallback(): void {
  if (typeof Intl === 'undefined' || typeof Intl.PluralRules === 'function') {
    return;
  }

  (Intl as { PluralRules: unknown }).PluralRules = FallbackPluralRules;
}
