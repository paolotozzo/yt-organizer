import { LabeledSwitch } from '@/components/LabeledSwitch';

import { useHideShortsSetting } from '../HideShortsProvider';
import { useTranslation } from 'react-i18next';

/** The Hide Shorts switch; the choice applies to every video list at once. */
export function HideShortsToggle() {
  const { t } = useTranslation();
  const { isHidingShorts, setIsHidingShorts } = useHideShortsSetting();

  return (
    <LabeledSwitch
      label={t('common.hideShorts')}
      isOn={isHidingShorts}
      onToggle={setIsHidingShorts}
    />
  );
}
