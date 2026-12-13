import { StyleSheet } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** Shared by the player's side panels that list choices. */
export const tvSidePanelStyles = StyleSheet.create({
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '800',
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: tvSpacing.small / 2,
    paddingBottom: tvSpacing.large,
  },
  heading: {
    marginTop: tvSpacing.small,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
  note: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  error: {
    color: colors.warning,
    fontSize: tvFontSizes.body,
  },
});
