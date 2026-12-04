import { TvToggleChip } from '@/components/tv/TvToggleChip';

import { useHideShortsSetting } from '../../HideShortsProvider';

/** The Hide Shorts switch for the remote; the choice applies to every video list at once. */
export function TvHideShortsChip() {
  const { isHidingShorts, setIsHidingShorts } = useHideShortsSetting();

  return <TvToggleChip label="Hide Shorts" isOn={isHidingShorts} onToggle={setIsHidingShorts} />;
}
