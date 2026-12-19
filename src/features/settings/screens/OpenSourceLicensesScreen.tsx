import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { useDesktopReadingPadding } from '@/features/layout/useDesktopReadingPadding';
import { colors, spacing } from '@/theme/colors';
import { openWebPage } from '@/utils/openWebPage';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';

import { RowChevron } from '../components/RowChevron';
import { OPEN_SOURCE_PACKAGES, type OpenSourcePackage } from '../openSourcePackages';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

/** Every open-source package the app is built from, with its license; tapping opens its page. */
export function OpenSourceLicensesScreen() {
  const { t } = useTranslation();
  const listBottomPadding = useNavigationBarClearance(spacing.large);

  const readingPadding = useDesktopReadingPadding();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={readingPadding}>
        <ScreenTopBar
          title={t('settings.licenses.title')}
          subtitle={t('settings.licenses.packageCount', { count: OPEN_SOURCE_PACKAGES.length })}
        />
      </View>
      <FlatList
        data={OPEN_SOURCE_PACKAGES}
        keyExtractor={(openSourcePackage) =>
          `${openSourcePackage.name}@${openSourcePackage.version}`
        }
        renderItem={({ item }) => <OpenSourcePackageRow openSourcePackage={item} />}
        ListHeaderComponent={
          <Text style={styles.intro}>{t('settings.licenses.intro')}</Text>
        }
        contentContainerStyle={{ paddingBottom: listBottomPadding, ...readingPadding }}
      />
      <NavigationBarScrim />
    </SafeAreaView>
  );
}

function OpenSourcePackageRow({ openSourcePackage }: { openSourcePackage: OpenSourcePackage }) {
  const { name, version, license, url } = openSourcePackage;

  return (
    <Pressable
      accessibilityRole={url ? 'link' : 'text'}
      accessibilityLabel={i18n.t('settings.licenses.packageLabel', { name, version, license })}
      disabled={!url}
      onPress={url ? () => openWebPage(url) : undefined}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <View style={styles.texts}>
        <Text style={styles.name} numberOfLines={1}>
          {name} <Text style={styles.version}>{version}</Text>
        </Text>
        <Text style={styles.license}>{license}</Text>
      </View>
      {url ? <RowChevron opensOutsideApp /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  intro: {
    paddingHorizontal: spacing.medium,
    paddingBottom: spacing.small,
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  pressedRow: {
    backgroundColor: colors.surface,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  version: {
    color: colors.textSecondary,
    fontWeight: '400',
  },
  license: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
