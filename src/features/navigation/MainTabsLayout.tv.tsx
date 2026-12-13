import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, Tabs, useIsFocused } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { TvFocusGuide, type TvFocusableView } from '@/components/tv/TvFocusGuide';
import {
  TvMainTabsFocusProvider,
  useOpenScreenAreaRegistration,
  type TvScreenBackHandler,
} from '@/features/navigation/tvMainTabsFocus';
import {
  TV_FOLDED_MENU_WIDTH,
  TV_MENU_FOLDED_ITEM_SIZE,
  TV_MENU_ICON_SIZE,
  TV_MENU_ITEM_PADDING_HORIZONTAL,
  TV_MENU_PADDING_LEFT,
  TV_MENU_PADDING_RIGHT,
  TV_UNFOLDED_MENU_WIDTH,
} from '@/features/navigation/tvSideMenuSizes';
import { TvWebViewPrewarmer } from '@/features/player/components/tv/TvWebViewPrewarmer';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvMenuItem = { routeName: string; title: string; iconName: IconName };

/** The same sections as the phone's tabs. */
const TV_MENU_ITEMS: readonly TvMenuItem[] = [
  { routeName: 'index', title: 'Home', iconName: 'home-variant' },
  {
    routeName: 'channel-browser',
    title: 'Channels',
    iconName: 'account-box-multiple',
  },
  { routeName: 'topics', title: 'Topics', iconName: 'folder-play' },
  { routeName: 'your-list', title: 'Your list', iconName: 'bookmark-multiple' },
];

/**
 * The Google TV layout: the sections as a menu down the left side, beside the open section's
 * screen. With the focus on it, the menu shows its labels and the screen beside it changes as the
 * focus moves through the sections; once the focus goes into a screen, the menu folds to its
 * icons and the screen takes the space. Focus follows one model, the same as the YouTube app's:
 *
 * - The app starts in Home, on its first video (see useTvStartFocus). While Home is still
 *   loading the focus waits on Home's menu item, and after a moment the menu unfolds there.
 * - The menu and the screen are two focus areas. Focus leaves the screen only by its left edge,
 *   into the menu; up, down and right at the screen's edges keep it where it is.
 * - Focus entering the menu, by pressing left or Back, lands straight on the open section's item,
 *   natively, so no other item is ever focused on the way.
 * - Focus entering the screen from the menu, by pressing right or OK on the open section's item,
 *   goes back to where it was last time, or to the screen's first control the first time.
 * - Moving up and down the menu opens each section, as on Google TV. Settings sits at the bottom
 *   and opens when pressed.
 * - Back from the screen first lets the screen step back within itself (see
 *   useTvScreenBackHandler), then goes to the menu, on the open section. Back from the menu goes
 *   to Home, and Back on Home leaves the app.
 */
export function MainTabsLayout() {
  const [hasMenuFocus, setHasMenuFocus] = useState(false);
  const [isStartFocusPending, setIsStartFocusPending] = useState(true);
  const endStartFocus = useCallback(() => setIsStartFocusPending(false), []);
  const screenBackHandlerRef = useRef<TvScreenBackHandler | null>(null);
  const openScreenAreaRef = useRef<TvFocusableView | null>(null);

  return (
    <TvMainTabsFocusProvider
      hasMenuFocus={hasMenuFocus}
      screenBackHandlerRef={screenBackHandlerRef}
      openScreenAreaRef={openScreenAreaRef}
      isStartFocusPending={isStartFocusPending}
      endStartFocus={endStartFocus}
    >
      <Tabs
        tabBar={(props) => (
          <TvSideMenu
            {...props}
            hasMenuFocus={hasMenuFocus}
            onMenuFocusChange={setHasMenuFocus}
            isStartFocusPending={isStartFocusPending}
            endStartFocus={endStartFocus}
            screenBackHandlerRef={screenBackHandlerRef}
            openScreenAreaRef={openScreenAreaRef}
          />
        )}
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
    </TvMainTabsFocusProvider>
  );
}

/** A section's screen as one focus area: see MainTabsLayout. */
function TvScreenFocusArea({ children }: { children: React.ReactNode }) {
  const registerOpenScreenArea = useOpenScreenAreaRegistration();

  return (
    <TvFocusGuide
      ref={registerOpenScreenArea}
      autoFocus
      trapFocusUp
      trapFocusDown
      trapFocusRight
      style={styles.screenArea}
    >
      {children}
    </TvFocusGuide>
  );
}

const HOME_ROUTE_NAME = 'index';

type TvSideMenuProps = BottomTabBarProps & {
  hasMenuFocus: boolean;
  onMenuFocusChange: (hasMenuFocus: boolean) => void;
  /** True from the app's start until the focus goes into Home or is moved (see useTvStartFocus). */
  isStartFocusPending: boolean;
  endStartFocus: () => void;
  screenBackHandlerRef: React.RefObject<TvScreenBackHandler | null>;
  openScreenAreaRef: React.RefObject<TvFocusableView | null>;
};

/** How long the start may wait for Home before the menu, which has the focus, unfolds. */
const START_WAIT_BEFORE_UNFOLDING_MS = 600;

/** True once the app has waited a while at the start for Home to show something to focus. */
function useIsStartWaitLong(isStartingInHome: boolean): boolean {
  const [isStartWaitLong, setIsStartWaitLong] = useState(false);

  useEffect(() => {
    if (!isStartingInHome) {
      return;
    }

    const timeout = setTimeout(() => setIsStartWaitLong(true), START_WAIT_BEFORE_UNFOLDING_MS);
    return () => clearTimeout(timeout);
  }, [isStartingInHome]);

  return isStartWaitLong;
}

/**
 * The side menu, one focus area (see MainTabsLayout). The menu guide's destination is always the
 * open section's item, so focus entering the menu lands there. A focus moving between items
 * while the menu already has the focus opens the item's section.
 *
 * The menu sits beside the screens, never over them: unfolded while it has the focus, folded to
 * its icons while the focus is in a screen. At the start the focus waits in the menu on its way
 * into Home; the menu stays folded for a moment so that a quick start doesn't flash it open.
 *
 * Items are keyed by route name, not route key: the tab navigator gives a section a new key the
 * first time it opens, and a new React key remounted the focused item, dropping the focus.
 */
function TvSideMenu({
  state,
  navigateToTab,
  hasMenuFocus,
  onMenuFocusChange,
  isStartFocusPending,
  endStartFocus,
  screenBackHandlerRef,
  openScreenAreaRef,
}: TvSideMenuProps) {
  const areTabsOnScreen = useIsFocused();
  const hasMenuFocusRef = useRef(false);
  const openRouteName = state.routes[state.index]?.name;
  const isStartingInHome = isStartFocusPending && openRouteName === HOME_ROUTE_NAME;
  const isStartWaitLong = useIsStartWaitLong(isStartingInHome);
  /** The menu shows its labels, beside the screen. */
  const isUnfolded = hasMenuFocus && (!isStartingInHome || isStartWaitLong);
  // The tab navigator updates its state a few frames after navigateToTab. Until then the item the
  // focus just left would still render as the open section, a visible flash on the TV. So a move
  // within the menu marks its target open at once, in the same render as the focus change.
  // The move stops counting once the navigator's open section changes from where it started.
  const [menuMove, setMenuMove] = useState<{ from?: string; to: string }>();
  const shownOpenRouteName =
    menuMove && menuMove.from === openRouteName ? menuMove.to : openRouteName;

  // The items' views, kept in state so that the menu re-aims once they exist. The ref callbacks
  // are stable, so React calls them only when an item mounts or unmounts.
  const [itemViews, setItemViews] = useState<Partial<Record<string, TvFocusableView>>>({});
  const itemRefCallbacks = useMemo(
    () =>
      Object.fromEntries(
        TV_MENU_ITEMS.map(({ routeName }) => [
          routeName,
          (view: TvFocusableView | null) =>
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
  const menuDestinations = useMemo(() => (openItemView ? [openItemView] : []), [openItemView]);

  function handleMenuFocusChange(isMenuFocused: boolean) {
    hasMenuFocusRef.current = isMenuFocused;
    onMenuFocusChange(isMenuFocused);

    if (!isMenuFocused) {
      endStartFocus();
    }
  }

  useEffect(() => {
    if (!areTabsOnScreen) {
      return;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!hasMenuFocusRef.current) {
        // From the screen: first a step back within it, then to the menu, on the open section.
        if (screenBackHandlerRef.current?.()) {
          return true;
        }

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
  }, [areTabsOnScreen, itemViews, openItemView, screenBackHandlerRef, shownOpenRouteName]);

  function handleItemFocus(routeName: string, routeKey: string) {
    if (!areTabsOnScreen || routeName === shownOpenRouteName) {
      return;
    }

    if (hasMenuFocusRef.current) {
      endStartFocus();
      setMenuMove({ from: openRouteName, to: routeName });
      navigateToTab(routeKey);
    }
  }

  function handleItemPress(routeName: string, routeKey: string) {
    if (routeName === shownOpenRouteName) {
      // OK on the open section goes back into it, like pressing right.
      openScreenAreaRef.current?.requestTVFocus?.();
      return;
    }

    setMenuMove(undefined);
    navigateToTab(routeKey);
  }

  return (
    // Up from Home and down from Settings keep the focus in the menu.
    // Focus entering the menu, from the screen or by Back, lands on the open section's item.
    <TvFocusGuide
      destinations={menuDestinations}
      trapFocusUp
      trapFocusDown
      onFocusEnter={() => handleMenuFocusChange(true)}
      onFocusLeave={() => handleMenuFocusChange(false)}
      style={[styles.menu, isUnfolded && styles.unfoldedMenu]}
      accessibilityRole="tablist"
    >
      <View style={styles.brand}>
        <Image source={VIDBENTO_LOGO} style={styles.logo} />
        {isUnfolded ? (
          <Text style={styles.appName} accessibilityLabel="VidBento">
            Vid<Text style={styles.appNameAccent}>Bento</Text>
          </Text>
        ) : null}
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
            onPress={() => handleItemPress(route.name, route.key)}
            style={({ focused }) => [
              styles.item,
              !isUnfolded && styles.foldedItem,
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
                  <MaterialCommunityIcons
                    name={item.iconName}
                    size={TV_MENU_ICON_SIZE}
                    color={contentColor}
                  />
                  {isUnfolded ? (
                    <Text style={[styles.itemLabel, { color: contentColor }]}>{item.title}</Text>
                  ) : null}
                </>
              );
            }}
          </Pressable>
        );
      })}
      <TvSettingsMenuItem isUnfolded={isUnfolded} />
    </TvFocusGuide>
  );
}

/**
 * Opens Settings over the sections, like a channel, so Back returns to the open section. Unlike
 * the sections it only opens when pressed: settings are visited, not browsed past.
 */
function TvSettingsMenuItem({ isUnfolded }: { isUnfolded: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onPress={() => router.push('/settings')}
      style={({ focused }) => [
        styles.item,
        !isUnfolded && styles.foldedItem,
        styles.settingsItem,
        focused && styles.focusedItem,
      ]}
    >
      {({ focused }) => {
        const contentColor = focused ? colors.onAccent : colors.textSecondary;

        return (
          <>
            <MaterialCommunityIcons
              name="cog-outline"
              size={TV_MENU_ICON_SIZE}
              color={contentColor}
            />
            {isUnfolded ? (
              <Text style={[styles.itemLabel, { color: contentColor }]}>Settings</Text>
            ) : null}
          </>
        );
      }}
    </Pressable>
  );
}

const VIDBENTO_LOGO = require('../../../assets/vidbento-logo.png');

const MENU_ITEM_GAP = tvSpacing.small + 4;

const styles = StyleSheet.create({
  scene: {
    backgroundColor: colors.background,
  },
  screenArea: {
    flex: 1,
  },
  menu: {
    width: TV_FOLDED_MENU_WIDTH,
    gap: tvSpacing.small,
    paddingTop: tvSpacing.screenVertical,
    paddingLeft: TV_MENU_PADDING_LEFT,
    paddingRight: TV_MENU_PADDING_RIGHT,
    backgroundColor: colors.background,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.surfaceBorder,
  },
  unfoldedMenu: {
    width: TV_UNFOLDED_MENU_WIDTH,
  },
  /** Lines up with the items' content (icon, then label), not with their pill edges. */
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: MENU_ITEM_GAP,
    paddingHorizontal: TV_MENU_ITEM_PADDING_HORIZONTAL,
    marginBottom: tvSpacing.medium,
  },
  logo: {
    width: TV_MENU_ICON_SIZE,
    height: TV_MENU_ICON_SIZE,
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
    paddingHorizontal: TV_MENU_ITEM_PADDING_HORIZONTAL,
    paddingVertical: tvSpacing.small + 2,
    borderRadius: 999,
  },
  foldedItem: {
    width: TV_MENU_FOLDED_ITEM_SIZE,
    height: TV_MENU_FOLDED_ITEM_SIZE,
    paddingVertical: 0,
    justifyContent: 'center',
    borderRadius: 12,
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
