import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, Tabs, useIsFocused } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TVFocusGuideView, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { TvWebViewPrewarmer } from '@/features/player/components/tv/TvWebViewPrewarmer';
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
 * A focus move from one menu item to the next reaches the new item within a few milliseconds of
 * leaving the old one. A focus that arrives without such a departure came from elsewhere.
 */
const MENU_FOCUS_MOVE_MILLISECONDS = 150;

/**
 * The Google TV layout: the phone's four tabs as a menu down the left side, which the remote
 * reaches by pressing left from the content. Moving the focus up and down the menu opens each
 * section, as on Google TV. Settings sits at the bottom of the menu and opens when pressed.
 */
export function MainTabsLayout() {
  return (
    <>
      <Tabs
        tabBar={(props) => <TvSideMenu {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarPosition: 'left',
          sceneStyle: styles.scene,
        }}
      >
        {TV_MENU_ITEMS.map((item) => (
          <Tabs.Screen key={item.routeName} name={item.routeName} options={{ title: item.title }} />
        ))}
      </Tabs>
      <TvWebViewPrewarmer />
    </>
  );
}

type FocusableView = ComponentRef<typeof View> & { requestTVFocus?: () => void };

/**
 * Moving the focus up and down the menu opens each section. A focus that lands on the menu any
 * other way (the remote entering it from the content, or Android placing a dropped focus on the
 * first item, Home) instead goes to the item of the open section, as in Google TV's own menu.
 * The two are told apart by timing: a move within the menu arrives right after another item
 * lost the focus.
 *
 * Items are keyed by route name, not route key: the tab navigator gives a section a new key the
 * first time it opens, and a new React key remounted the focused item, dropping the focus.
 */
function TvSideMenu({ state, navigateToTab }: BottomTabBarProps) {
  const areTabsOnScreen = useIsFocused();
  const isFocusMovingWithinMenuRef = useRef(false);
  const itemViewsRef = useRef(new Map<string, FocusableView>());
  const openRouteName = state.routes[state.index]?.name;
  // The tab navigator updates its state a few frames after navigateToTab. Until then the item the
  // focus just left would still render as the open section, a visible flash on the TV. So a move
  // within the menu marks its target open at once, in the same render as the focus change.
  // The move stops counting once the navigator's open section changes from where it started.
  const [menuMove, setMenuMove] = useState<{ from?: string; to: string }>();
  const shownOpenRouteName =
    menuMove && menuMove.from === openRouteName ? menuMove.to : openRouteName;

  function markFocusLeftMenuItem() {
    isFocusMovingWithinMenuRef.current = true;
    setTimeout(() => {
      isFocusMovingWithinMenuRef.current = false;
    }, MENU_FOCUS_MOVE_MILLISECONDS);
  }

  function handleItemFocus(routeName: string, routeKey: string) {
    const hasMovedWithinMenu = isFocusMovingWithinMenuRef.current;
    // One blur allows one section change.
    isFocusMovingWithinMenuRef.current = false;

    if (!areTabsOnScreen) {
      return;
    }

    if (hasMovedWithinMenu) {
      setMenuMove({ from: openRouteName, to: routeName });
      navigateToTab(routeKey);
    } else if (routeName !== openRouteName && openRouteName) {
      itemViewsRef.current.get(openRouteName)?.requestTVFocus?.();
    }
  }

  return (
    // Up from Home and down from the last item keep the focus in the menu.
    <TVFocusGuideView trapFocusUp trapFocusDown style={styles.menu} accessibilityRole="tablist">
      <Text style={styles.appName}>VidBento</Text>
      {state.routes.map((route) => {
        const item = TV_MENU_ITEMS.find((menuItem) => menuItem.routeName === route.name);

        if (!item) {
          return null;
        }

        const isOpen = route.name === shownOpenRouteName;

        return (
          <Pressable
            key={route.name}
            accessibilityRole="tab"
            accessibilityState={{ selected: isOpen }}
            accessibilityLabel={item.title}
            ref={(view: FocusableView | null) => {
              if (view) {
                itemViewsRef.current.set(route.name, view);
              } else {
                itemViewsRef.current.delete(route.name);
              }
            }}
            onFocus={() => handleItemFocus(route.name, route.key)}
            onBlur={markFocusLeftMenuItem}
            onPress={() => {
              setMenuMove(undefined);
              navigateToTab(route.key);
            }}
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
      <TvSettingsMenuItem onBlur={markFocusLeftMenuItem} />
    </TVFocusGuideView>
  );
}

/**
 * Opens Settings over the sections, like a channel, so Back returns to the open section. Unlike
 * the sections it only opens when pressed: settings are visited, not browsed past. Leaving it
 * counts as a move within the menu, so going up from it opens the section above, as between
 * sections.
 */
function TvSettingsMenuItem({ onBlur }: { onBlur: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onBlur={onBlur}
      onPress={() => router.push('/settings')}
      style={({ focused }) => [styles.item, styles.settingsItem, focused && styles.focusedItem]}
    >
      {({ focused }) => {
        const contentColor = focused ? colors.onAccent : colors.textSecondary;

        return (
          <>
            <MaterialCommunityIcons name="cog-outline" size={22} color={contentColor} />
            <Text style={[styles.itemLabel, { color: contentColor }]}>Settings</Text>
          </>
        );
      }}
    </Pressable>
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
  /** Kept apart from the sections, at the bottom of the menu. */
  settingsItem: {
    marginTop: 'auto',
    marginBottom: tvSpacing.screenVertical,
  },
  focusedItem: {
    backgroundColor: colors.accent,
  },
  itemLabel: {
    fontSize: tvFontSizes.body + 1,
    fontWeight: '700',
  },
});
