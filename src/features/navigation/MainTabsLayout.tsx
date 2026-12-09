import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors } from '@/theme/colors';

import { usePhoneTabBarSafeAreaStyle } from './usePhoneTabBarSafeAreaStyle';

/**
 * The bottom navigation: Home (the organized inbox), Topics (each topic's newest videos),
 * Today (a random viewing plan and the newest videos of each topic) and Your list (videos to
 * continue and the saved lists). Screens opened from any tab, such as a channel or the player,
 * cover the bar.
 */
export function MainTabsLayout() {
  const tabBarSafeAreaStyle = usePhoneTabBarSafeAreaStyle();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: styles.scene,
        tabBarStyle: [styles.tabBar, tabBarSafeAreaStyle],
        tabBarLabelStyle: styles.tabLabel,
        tabBarActiveTintColor: ACTIVE_TAB_COLOR,
        tabBarInactiveTintColor: INACTIVE_TAB_COLOR,
        // The search keyboard on Home would otherwise push the bar up above it.
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: renderTabIcon('home-variant', 'home-variant-outline'),
        }}
      />
      <Tabs.Screen
        name="topics"
        options={{
          title: 'Topics',
          tabBarIcon: renderTabIcon('folder-play', 'folder-play-outline'),
        }}
      />
      <Tabs.Screen
        name="today"
        options={{
          title: 'Today',
          tabBarIcon: renderTabIcon('calendar-today', 'calendar-today-outline'),
        }}
      />
      <Tabs.Screen
        name="your-list"
        options={{
          title: 'Your list',
          tabBarIcon: renderTabIcon('bookmark-multiple', 'bookmark-multiple-outline'),
        }}
      />
      {/* The TV's channel browser: on the phone, Home is the channel inbox already. */}
      <Tabs.Screen name="channel-browser" options={{ href: null }} />
    </Tabs>
  );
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
