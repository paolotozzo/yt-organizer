import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvControl, tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useTranslation } from 'react-i18next';

/** What an active search narrows the channel list to. */
export type TvActiveSearch = {
  /** The keywords and topics, e.g. "“news” in Money". */
  title: string;
  /** How much of the list is left, e.g. "3 of 240 channels". */
  subtitle: string;
};

type TvActiveSearchCardProps = {
  search: TvActiveSearch;
  /** Lists every channel again. */
  onClear: () => void;
};

/**
 * Says above the channel list that it only shows what a search found, tinted like a switched-on
 * chip so it stands out when coming back to the list. OK clears the search.
 */
export function TvActiveSearchCard({ search, onClear }: TvActiveSearchCardProps) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('inbox.clearSearchLabel', { title: search.title, subtitle: search.subtitle })}
      onPress={onClear}
      style={({ focused }) => [styles.card, focused && styles.focusedCard]}
    >
      {({ focused }) => {
        const accentColor = focused ? colors.onAccent : colors.accent;

        return (
          <>
            <View style={styles.texts}>
              <Text
                style={[styles.title, { color: focused ? colors.onAccent : colors.textPrimary }]}
                numberOfLines={1}
              >
                {search.title}
              </Text>
              <Text
                style={[styles.subtitle, { color: focused ? colors.onAccent : colors.textSecondary }]}
                numberOfLines={1}
              >
                {search.subtitle}
              </Text>
            </View>
            <MaterialCommunityIcons name="close" size={tvControl.iconSize} color={accentColor} />
            <Text style={[styles.clearLabel, { color: accentColor }]}>{t('common.clear')}</Text>
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small / 2,
    paddingHorizontal: tvSpacing.medium - 2,
    paddingVertical: tvSpacing.small,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.selectionBackground,
  },
  focusedCard: {
    backgroundColor: colors.accent,
    transform: [{ scale: tvFocus.scale }],
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: tvFontSizes.caption,
  },
  clearLabel: {
    fontSize: tvFontSizes.body,
    fontWeight: tvControl.fontWeight,
  },
});
