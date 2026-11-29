import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs, useIsFocused } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvMenuItem = { routeName: string; title: string; iconName: IconName };

/** The same four sections as the phone's bottom tabs, in the same order. */
const TV_MENU_ITEMS: readonly TvMenuItem[] = [
  { routeName: 'index', title: 'Home', iconName: 'home-variant' },
  { routeName: 'topics', title: 'Topics', iconName: 'folder-play' },
  { routeName: 'today', title: 'Today', iconName: 'calendar-today' },
  { routeName: 'your-list', title: 'Your list', iconName: 'bookmark-multiple' },
];

/**
 * The Google TV layout: the phone's four tabs as a menu down the left side, which the remote
 * reaches by pressing left from the content. Focusing an item opens its section, as on Google TV.
 */
export function MainTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TvSideMenu {...props} />}
      screenOptions={{ headerShown: false, tabBarPosition: 'left', sceneStyle: styles.scene }}
    >
      {TV_MENU_ITEMS.map((item) => (
        <Tabs.Screen key={item.routeName} name={item.routeName} options={{ title: item.title }} />
      ))}
    </Tabs>
  );
}

function TvSideMenu({ state, navigateToTab }: BottomTabBarProps) {
  // While a screen such as the player covers the tabs, Android may hand the focus to a menu item
  // underneath (e.g. when the player's WebView takes none). Opening its section then would close
  // the covering screen, so focus only opens a section while the tabs are on screen.
  const areTabsOnScreen = useIsFocused();

  return (
    <View style={styles.menu} accessibilityRole="tablist">
      <Text style={styles.appName}>Channel Desk</Text>
      {state.routes.map((route, routeIndex) => {
        const item = TV_MENU_ITEMS.find((menuItem) => menuItem.routeName === route.name);

        if (!item) {
          return null;
        }

        const isOpen = routeIndex === state.index;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isOpen }}
            accessibilityLabel={item.title}
            onFocus={() => {
              if (areTabsOnScreen) {
                navigateToTab(route.key);
              }
            }}
            onPress={() => navigateToTab(route.key)}
            style={({ focused }) => [
              styles.item,
              isOpen && styles.openItem,
              focused && styles.focusedItem,
            ]}
          >
            {({ focused }) => {
              const contentColor = focused
                ? colors.onAccent
                : isOpen
                  ? colors.accent
                  : colors.textSecondary;

              return (
                <>
                  <MaterialCommunityIcons name={item.iconName} size={22} color={contentColor} />
                  <Text style={[styles.itemLabel, { color: contentColor }]}>{item.title}</Text>
                </>
              );
            }}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    backgroundColor: colors.background,
  },
  menu: {
    width: 176,
    gap: tvSpacing.small,
    paddingTop: tvSpacing.screenVertical,
    paddingLeft: tvSpacing.large,
    paddingRight: tvSpacing.medium,
    backgroundColor: colors.background,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.surfaceBorder,
  },
  appName: {
    marginBottom: tvSpacing.medium,
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '800',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small + 4,
    paddingHorizontal: tvSpacing.medium,
    paddingVertical: tvSpacing.small + 2,
    borderRadius: 999,
  },
  openItem: {
    backgroundColor: colors.selectionBackground,
  },
  focusedItem: {
    backgroundColor: colors.accent,
  },
  itemLabel: {
    fontSize: tvFontSizes.body + 1,
    fontWeight: '700',
  },
});
