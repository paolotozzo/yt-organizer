import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, usePathname, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/IconButton';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { DESKTOP_SIDE_MENU_WIDTH } from '@/features/layout/desktopLayoutSizes';
import { colors, spacing } from '@/theme/colors';

type MenuItem = {
  href: Href;
  /** The path that shows the item as open; other screens (a channel, the player) open none. */
  path: string;
  titleKey: 'home' | 'channels' | 'topics' | 'yourList' | 'settings';
  iconName: IconName;
  openIconName: IconName;
};

/** The same sections as the phone's tabs and the TV's menu, plus Settings. */
const SECTION_ITEMS: readonly MenuItem[] = [
  { href: '/', path: '/', titleKey: 'home', iconName: 'home-variant-outline', openIconName: 'home-variant' },
  {
    href: '/channel-browser',
    path: '/channel-browser',
    titleKey: 'channels',
    iconName: 'account-box-multiple-outline',
    openIconName: 'account-box-multiple',
  },
  { href: '/topics', path: '/topics', titleKey: 'topics', iconName: 'folder-play-outline', openIconName: 'folder-play' },
  {
    href: '/your-list',
    path: '/your-list',
    titleKey: 'yourList',
    iconName: 'bookmark-multiple-outline',
    openIconName: 'bookmark-multiple',
  },
];

const SETTINGS_ITEM: MenuItem = {
  href: '/settings',
  path: '/settings',
  titleKey: 'settings',
  iconName: 'cog-outline',
  openIconName: 'cog',
};

/**
 * The signed-in web app's frame. In a wide window, a side menu stays beside every screen, as on
 * YouTube's website, and the phone's bottom tabs are hidden (see MainTabsLayout). In a narrow
 * window, such as a phone's browser, the app looks like the phone app.
 */
export function DesktopShell({ children }: { children: ReactNode }) {
  const { isDesktop } = useDesktopLayout();

  if (!isDesktop) {
    return children;
  }

  return (
    <View style={styles.shell}>
      <DesktopSideMenu />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

function DesktopSideMenu() {
  const pathname = usePathname();

  return (
    <View style={styles.menu} accessibilityRole="navigation">
      <View style={styles.brand}>
        <Image source={VIDBENTO_LOGO} style={styles.logo} />
        <Text style={styles.appName} accessibilityLabel="VidBento">
          Vid<Text style={styles.appNameAccent}>Bento</Text>
        </Text>
      </View>
      {SECTION_ITEMS.map((item) => (
        <SideMenuItem key={item.path} item={item} isOpen={pathname === item.path} />
      ))}
      <View style={styles.spacer} />
      <SideMenuItem item={SETTINGS_ITEM} isOpen={pathname.startsWith(SETTINGS_ITEM.path)} />
    </View>
  );
}

function SideMenuItem({ item, isOpen }: { item: MenuItem; isOpen: boolean }) {
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: isOpen }}
      onPress={() => router.navigate(item.href)}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
      style={[styles.item, isHovered && styles.hoveredItem, isOpen && styles.openItem]}
    >
      <MaterialCommunityIcons
        name={isOpen ? item.openIconName : item.iconName}
        size={22}
        color={isOpen ? colors.accent : colors.textSecondary}
      />
      <Text style={[styles.itemLabel, isOpen && styles.openItemLabel]}>
        {t(`navigation.${item.titleKey}`)}
      </Text>
    </Pressable>
  );
}

const VIDBENTO_LOGO = require('../../../assets/vidbento-logo.png');

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  menu: {
    width: DESKTOP_SIDE_MENU_WIDTH,
    paddingHorizontal: spacing.small,
    paddingTop: spacing.medium,
    paddingBottom: spacing.medium,
    gap: 2,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.surfaceBorder,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small + 4,
    paddingHorizontal: spacing.medium,
    marginBottom: spacing.medium,
  },
  logo: {
    width: 28,
    height: 28,
  },
  appName: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  appNameAccent: {
    color: colors.accent,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingHorizontal: spacing.medium,
    paddingVertical: 10,
    borderRadius: 10,
  },
  hoveredItem: {
    backgroundColor: colors.surface,
  },
  openItem: {
    backgroundColor: colors.selectionBackground,
  },
  itemLabel: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  openItemLabel: {
    color: colors.textPrimary,
  },
  spacer: {
    flex: 1,
  },
});
