import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { colors } from '@/theme/colors';

import { usePhoneTabBarSafeAreaStyle } from './usePhoneTabBarSafeAreaStyle';
import { useTranslation } from 'react-i18next';

/**
 * The bottom navigation, with the same sections as the TV's side menu: Home (what to watch now),
 * Channels (the organized inbox), Topics (each topic's newest videos) and Your list (videos to
 * continue and the saved lists). Screens opened from any tab, such as a channel or the player,
 * cover the bar.
 */
export function MainTabsLayout() {
  const { t } = useTranslation();
  const tabBarSafeAreaStyle = usePhoneTabBarSafeAreaStyle();
  // The web app's desktop layout has a side menu instead (see DesktopShell.web.tsx).
  const { isDesktop } = useDesktopLayout();

  return (
    <Tabs
      tabBar={isDesktop ? renderNoTabBar : undefined}
      screenOptions={{
        headerShown: false,
        sceneStyle: styles.scene,
        tabBarStyle: [styles.tabBar, tabBarSafeAreaStyle],
        tabBarLabelStyle: styles.tabLabel,
        tabBarActiveTintColor: ACTIVE_TAB_COLOR,
        tabBarInactiveTintColor: INACTIVE_TAB_COLOR,
        // The search keyboard on Channels would otherwise push the bar up above it.
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('navigation.home'),
          tabBarIcon: renderTabIcon('home-variant', 'home-variant-outline'),
        }}
      />
      <Tabs.Screen
        name="channel-browser"
        options={{
          title: t('navigation.channels'),
          tabBarIcon: renderTabIcon('account-box-multiple', 'account-box-multiple-outline'),
        }}
      />
      <Tabs.Screen
        name="topics"
        options={{
          title: t('navigation.topics'),
          tabBarIcon: renderTabIcon('folder-play', 'folder-play-outline'),
        }}
      />
      <Tabs.Screen
        name="your-list"
        options={{
          title: t('navigation.yourList'),
          tabBarIcon: renderTabIcon('bookmark-multiple', 'bookmark-multiple-outline'),
        }}
      />
    </Tabs>
  );
}

function renderNoTabBar() {
  return null;
}

const ACTIVE_TAB_COLOR = colors.accent;
const INACTIVE_TAB_COLOR = colors.textSecondary;

type TabIconProps = { focused: boolean; size: number };

/** A filled, accent-colored icon for the open tab and an outlined one for the others. */
function renderTabIcon(focusedIconName: IconName, unfocusedIconName: IconName) {
  return function TabIcon({ focused, size }: TabIconProps) {
    return (
      <MaterialCommunityIcons
        name={focused ? focusedIconName : unfocusedIconName}
        color={focused ? ACTIVE_TAB_COLOR : INACTIVE_TAB_COLOR}
        size={size}
      />
    );
  };
}

const styles = StyleSheet.create({
  scene: {
    backgroundColor: colors.background,
  },
  tabBar: {
    backgroundColor: colors.background,
    borderTopColor: colors.surfaceBorder,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});
