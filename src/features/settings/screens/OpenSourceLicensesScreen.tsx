import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import { colors, spacing } from '@/theme/colors';
import { openWebPage } from '@/utils/openWebPage';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';

import { RowChevron } from '../components/RowChevron';
import { OPEN_SOURCE_PACKAGES, type OpenSourcePackage } from '../openSourcePackages';

/** Every open-source package the app is built from, with its license; tapping opens its page. */
export function OpenSourceLicensesScreen() {
  const listBottomPadding = useNavigationBarClearance(spacing.large);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar
        title="Open-source licenses"
        subtitle={`${OPEN_SOURCE_PACKAGES.length} packages`}
      />
      <FlatList
        data={OPEN_SOURCE_PACKAGES}
        keyExtractor={(openSourcePackage) =>
          `${openSourcePackage.name}@${openSourcePackage.version}`
        }
        renderItem={({ item }) => <OpenSourcePackageRow openSourcePackage={item} />}
        ListHeaderComponent={
          <Text style={styles.intro}>
            VidBento is built with these open-source packages. Thank you to their authors.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: listBottomPadding }}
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
      accessibilityLabel={`${name} ${version}, ${license} license`}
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
