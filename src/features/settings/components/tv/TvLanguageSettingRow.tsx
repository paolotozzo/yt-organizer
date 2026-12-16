import { useTranslation } from 'react-i18next';

import { useLanguageSetting } from '@/i18n/useLanguageSetting';

import { TvSettingsRow } from './TvSettingsRow';

/**
 * The app language on Google TV, which has no per-app language setting of its own. Each press
 * moves to the next choice, as Hide Shorts toggles, so there is no dialog to open.
 */
export function TvLanguageSettingRow() {
  const { t } = useTranslation();
  const { options, selected, setPreference } = useLanguageSetting();

  function pickNext() {
    const index = options.findIndex((option) => option.value === selected.value);
    setPreference(options[(index + 1) % options.length].value);
  }

  return (
    <TvSettingsRow
      iconName="translate"
      label={t('settings.language.label')}
      value={selected.label}
      onPress={pickNext}
    />
  );
}
