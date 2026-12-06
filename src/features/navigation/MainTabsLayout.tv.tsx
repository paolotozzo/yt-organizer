import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, Tabs, useIsFocused } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  BackHandler,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TVFocusGuideView,
  View,
} from 'react-native';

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
 * The Google TV layout: the phone's four tabs as a menu down the left side, beside the open
 * section's screen. Focus follows one model, the same as the YouTube app's:
 *
 * - The menu and the screen are two focus areas. Focus leaves the screen only by its left edge,
 *   into the menu; up, down and right at the screen's edges keep it where it is.
 * - Focus entering the menu, by pressing left or Back, lands straight on the open section's item,
 *   natively, so no other item is ever focused on the way.
 * - Focus entering the screen from the menu goes back to where it was last time, or to the
 *   screen's first control the first time.
 * - Moving up and down the menu opens each section, as on Google TV. Settings sits at the bottom
 *   and opens when pressed.
 * - Back from the screen goes to the menu, on the open section. Back from the menu goes to Home,
 *   and Back on Home leaves the app.
 */
export function MainTabsLayout() {
  return (
    <>
      <Tabs
        tabBar={(props) => <TvSideMenu {...props} />}
        screenLayout={({ children }) => <TvScreenFocusArea>{children}</TvScreenFocusArea>}
        // Back is handled by the menu, which knows where the focus is.
        backBehavior="none"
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

/** A section's screen as one focus area: see MainTabsLayout. */
function TvScreenFocusArea({ children }: { children: React.ReactNode }) {
  return (
    <TVFocusGuideView autoFocus trapFocusUp trapFocusDown trapFocusRight style={styles.screenArea}>
      {children}
    </TVFocusGuideView>
  );
}

type FocusableView = ComponentRef<typeof View> & { requestTVFocus?: () => void };

const HOME_ROUTE_NAME = 'index';

/**
 * The side menu, one focus area (see MainTabsLayout). The menu guide's destination is always the
 * open section's item, so focus entering the menu lands there. A focus moving between items
 * while the menu already has the focus opens the item's section.
 *
 * Items are keyed by route name, not route key: the tab navigator gives a section a new key the
 * first time it opens, and a new React key remounted the focused item, dropping the focus.
 */
function TvSideMenu({ state, navigateToTab }: BottomTabBarProps) {
  const areTabsOnScreen = useIsFocused();
  const hasMenuFocusRef = useRef(false);
  const openRouteName = state.routes[state.index]?.name;
  // The tab navigator updates its state a few frames after navigateToTab. Until then the item the
  // focus just left would still render as the open section, a visible flash on the TV. So a move
  // within the menu marks its target open at once, in the same render as the focus change.
  // The move stops counting once the navigator's open section changes from where it started.
  const [menuMove, setMenuMove] = useState<{ from?: string; to: string }>();
  const shownOpenRouteName =
    menuMove && menuMove.from === openRouteName ? menuMove.to : openRouteName;

  // The items' views, kept in state so that the menu re-aims once they exist. The ref callbacks
  // are stable, so React calls them only when an item mounts or unmounts.
  const [itemViews, setItemViews] = useState<Partial<Record<string, FocusableView>>>({});
  const itemRefCallbacks = useMemo(
    () =>
      Object.fromEntries(
        TV_MENU_ITEMS.map(({ routeName }) => [
          routeName,
          (view: FocusableView | null) =>
            setItemViews((views) =>
              views[routeName] === (view ?? undefined)
                ? views
                : { ...views, [routeName]: view ?? undefined },
            ),
        ]),
      ),
    [],
  );
  const openItemView = shownOpenRouteName ? itemViews[shownOpenRouteName] : undefined;

  useEffect(() => {
    if (!areTabsOnScreen) {
      return;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!hasMenuFocusRef.current) {
        // From the screen: to the menu, on the open section.
        openItemView?.requestTVFocus?.();
        return true;
      }

      if (shownOpenRouteName !== HOME_ROUTE_NAME) {
        // From the menu: to Home, which opens as the focus reaches it.
        itemViews[HOME_ROUTE_NAME]?.requestTVFocus?.();
        return true;
      }

      // Back on Home's menu item leaves the app.
      return false;
    });

    return () => subscription.remove();
  }, [areTabsOnScreen, itemViews, openItemView, shownOpenRouteName]);

  function handleItemFocus(routeName: string, routeKey: string) {
    if (!areTabsOnScreen || routeName === shownOpenRouteName) {
      return;
    }

    if (hasMenuFocusRef.current) {
      setMenuMove({ from: openRouteName, to: routeName });
      navigateToTab(routeKey);
    }
  }

  return (
    // Up from Home and down from Settings keep the focus in the menu.
    // Focus entering the menu, from the screen or by Back, lands on the open section's item.
    <TVFocusGuideView
      destinations={openItemView ? [openItemView] : undefined}
      trapFocusUp
      trapFocusDown
      onFocusEnter={() => {
        hasMenuFocusRef.current = true;
      }}
      onFocusLeave={() => {
        hasMenuFocusRef.current = false;
      }}
      style={styles.menu}
      accessibilityRole="tablist"
    >
      <View style={styles.brand}>
        <Image source={VIDBENTO_LOGO} style={styles.logo} />
        <Text style={styles.appName} accessibilityLabel="VidBento">
          Vid<Text style={styles.appNameAccent}>Bento</Text>
        </Text>
      </View>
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
            // The app opens with the focus on the open section's item.
            hasTVPreferredFocus={isOpen}
            ref={itemRefCallbacks[route.name]}
            onFocus={() => handleItemFocus(route.name, route.key)}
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
      <TvSettingsMenuItem />
    </TVFocusGuideView>
  );
}

/**
 * Opens Settings over the sections, like a channel, so Back returns to the open section. Unlike
 * the sections it only opens when pressed: settings are visited, not browsed past.
 */
function TvSettingsMenuItem() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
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

const VIDBENTO_LOGO = require('../../../assets/vidbento-logo.png');

const MENU_ITEM_GAP = tvSpacing.small + 4;
const MENU_ITEM_PADDING_HORIZONTAL = tvSpacing.medium;

const styles = StyleSheet.create({
  scene: {
    backgroundColor: colors.background,
  },
  screenArea: {
    flex: 1,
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
  /** Lines up with the items' content (icon, then label), not with their pill edges. */
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: MENU_ITEM_GAP,
    paddingHorizontal: MENU_ITEM_PADDING_HORIZONTAL,
    marginBottom: tvSpacing.medium,
  },
  logo: {
    width: 22,
    height: 22,
  },
  appName: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '800',
  },
  appNameAccent: {
    color: colors.accent,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: MENU_ITEM_GAP,
    paddingHorizontal: MENU_ITEM_PADDING_HORIZONTAL,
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
