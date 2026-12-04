import { LabeledSwitch } from '@/components/LabeledSwitch';

import { useHideShortsSetting } from '../HideShortsProvider';

/** The Hide Shorts switch; the choice applies to every video list at once. */
export function HideShortsToggle() {
  const { isHidingShorts, setIsHidingShorts } = useHideShortsSetting();

  return (
    <LabeledSwitch
      label="Hide Shorts"
      isOn={isHidingShorts}
      onToggle={setIsHidingShorts}
    />
  );
}
