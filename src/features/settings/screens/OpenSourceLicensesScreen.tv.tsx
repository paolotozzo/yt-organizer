import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { OPEN_SOURCE_PACKAGES, type OpenSourcePackage } from '../openSourcePackages';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

/**
 * The open-source packages on Google TV. Each row is focusable only so the remote can scroll
 * the list; there is no browser to open their pages.
 */
export function OpenSourceLicensesScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.content}
        data={OPEN_SOURCE_PACKAGES}
        keyExtractor={(openSourcePackage) =>
          `${openSourcePackage.name}@${openSourcePackage.version}`
        }
        renderItem={({ item, index }) => (
          <OpenSourcePackageRow openSourcePackage={item} hasTVPreferredFocus={index === 0} />
        )}
        ListHeaderComponent={
          <>
            <Text style={styles.title} accessibilityRole="header">
              {t('settings.licenses.title')}
            </Text>
            <Text style={styles.intro}>
              {t('settings.licenses.introWithCount', { count: OPEN_SOURCE_PACKAGES.length })}
            </Text>
          </>
        }
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={5}
      />
    </View>
  );
}

function OpenSourcePackageRow({
  openSourcePackage,
  hasTVPreferredFocus,
}: {
  openSourcePackage: OpenSourcePackage;
  hasTVPreferredFocus: boolean;
}) {
  const { name, version, license, url } = openSourcePackage;

  return (
    <Pressable
      accessibilityLabel={i18n.t('settings.licenses.packageLabel', { name, version, license })}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={({ focused }) => [styles.row, focused && styles.focusedRow]}
    >
      <Text style={styles.name} numberOfLines={1}>
        {name} <Text style={styles.secondary}>{version}</Text>
      </Text>
      <Text style={[styles.secondary, styles.license]} numberOfLines={1}>
        {license}
      </Text>
      {url ? (
        <Text style={[styles.secondary, styles.url]} numberOfLines={1}>
          {url.replace(/^https:\/\//, '')}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 2,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingVertical: tvSpacing.screenVertical,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  intro: {
    marginBottom: tvSpacing.medium,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    paddingHorizontal: tvSpacing.medium,
    paddingVertical: tvSpacing.small,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  focusedRow: {
    borderColor: tvFocus.borderColor,
    backgroundColor: colors.surface,
  },
  name: {
    flex: 2,
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
    fontWeight: '600',
  },
  secondary: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    fontWeight: '400',
  },
  license: {
    flex: 1,
  },
  url: {
    flex: 2,
  },
});
