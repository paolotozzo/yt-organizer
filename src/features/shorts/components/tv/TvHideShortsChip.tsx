import { TvToggleChip } from '@/components/tv/TvToggleChip';

import { useHideShortsSetting } from '../../HideShortsProvider';
import { useTranslation } from 'react-i18next';

/** The Hide Shorts switch for the remote; the choice applies to every video list at once. */
export function TvHideShortsChip() {
  const { t } = useTranslation();
  const { isHidingShorts, setIsHidingShorts } = useHideShortsSetting();

  return <TvToggleChip label={t('common.hideShorts')} isOn={isHidingShorts} onToggle={setIsHidingShorts} />;
}
