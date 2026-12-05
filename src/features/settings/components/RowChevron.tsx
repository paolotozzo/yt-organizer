import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { colors } from '@/theme/colors';

type RowChevronProps = {
  /** True for links that leave the app, which show an "open outside" arrow instead. */
  opensOutsideApp?: boolean;
};

/** The marker at the end of a row that opens something: another screen or a web page. */
export function RowChevron({ opensOutsideApp = false }: RowChevronProps) {
  return (
    <MaterialCommunityIcons
      name={opensOutsideApp ? 'open-in-new' : 'chevron-right'}
      size={20}
      color={colors.textSecondary}
    />
  );
}
