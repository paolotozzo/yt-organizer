import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import type { AuthenticatedUser } from '@/features/auth/authSession';
import { useSyncConnectionCheck } from '@/features/sync/useSyncConnectionCheck';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvSettingsRow } from '../components/tv/TvSettingsRow';
import { DELETE_DATA_ACTION, DISCONNECT_ACCOUNT_ACTION } from '../accountActions';
import { LEGAL_LINKS } from '../settingsLinks';
import { useSettingsScreen } from '../useSettingsScreen';

const ACCOUNT_AVATAR_SIZE = 48;

/**
 * Settings on Google TV, in two columns that fit the screen without scrolling: the account and
 * its actions on the left, About on the right. The TV has no web browser, so policies show
 * their address to visit on a phone instead of opening.
 */
export function SettingsScreen() {
  const settings = useSettingsScreen();
  const syncCheck = useSyncConnectionCheck();

  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        Settings
      </Text>
      <View style={styles.columns}>
        <View style={styles.column}>
          {settings.user ? <AccountSummary user={settings.user} /> : null}
          <SettingsGroup title="Account">
            <TvSettingsRow
              iconName="filmstrip-box-multiple"
              label="Hide Shorts"
              value={settings.isHidingShorts ? 'On' : 'Off'}
              accessibilityRole="switch"
              accessibilityState={{ checked: settings.isHidingShorts }}
              onPress={() => settings.setIsHidingShorts(!settings.isHidingShorts)}
              hasTVPreferredFocus
            />
            <TvSettingsRow
              iconName="cached"
              label="Clear cached data"
              value={settings.isReloadingSubscriptions ? 'Reloading…' : undefined}
              // Stays focusable while reloading, so the focus doesn't jump away from it.
              onPress={settings.isReloadingSubscriptions ? () => {} : settings.clearCachedData}
            />
            <TvSettingsRow iconName="logout" label="Sign out" onPress={settings.signOut} />
            <TvSettingsRow
              iconName={DELETE_DATA_ACTION.iconName}
              label={DELETE_DATA_ACTION.label}
              onPress={settings.deleteMyData}
            />
            <TvSettingsRow
              iconName={DISCONNECT_ACCOUNT_ACTION.iconName}
              label={DISCONNECT_ACCOUNT_ACTION.label}
              value={settings.isDisconnecting ? 'Disconnecting…' : undefined}
              // Stays focusable while disconnecting, so the focus doesn't jump away from it.
              onPress={settings.isDisconnecting ? () => {} : settings.disconnectAccount}
            />
          </SettingsGroup>
        </View>

        <View style={styles.column}>
          <SettingsGroup title="Sync test">
            <TvSettingsRow
              iconName="cloud-sync-outline"
              label="Check cloud sync"
              value={syncCheck.statusLabel}
              // Stays focusable while checking, so the focus doesn't jump away from it.
              onPress={syncCheck.isRunning ? () => {} : syncCheck.runCheck}
            />
            {syncCheck.summary ? <Text style={styles.syncSummary}>{syncCheck.summary}</Text> : null}
          </SettingsGroup>
          <SettingsGroup title="About">
            <TvSettingsRow
              iconName="information-outline"
              label="Version"
              value={settings.appVersion}
            />
            <TvSettingsRow
              iconName="license"
              label="Open-source licenses"
              onPress={() => router.push('/settings/open-source-licenses')}
            />
            {LEGAL_LINKS.map(({ label, iconName, displayUrl }) => (
              <TvSettingsRow
                key={label}
                iconName={iconName}
                label={label}
                value={displayUrl ?? undefined}
                isComingSoon={displayUrl === null}
              />
            ))}
          </SettingsGroup>
        </View>
      </View>
    </View>
  );
}

function AccountSummary({ user }: { user: AuthenticatedUser }) {
  return (
    <View style={styles.account}>
      <Avatar imageUrl={user.photoUrl} name={user.displayName} size={ACCOUNT_AVATAR_SIZE} />
      <View style={styles.accountTexts}>
        <Text style={styles.accountName} numberOfLines={1}>
          {user.displayName}
        </Text>
        <Text style={styles.accountEmail} numberOfLines={1}>
          {user.email}
        </Text>
      </View>
    </View>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: tvSpacing.medium,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingVertical: tvSpacing.screenVertical,
    backgroundColor: colors.background,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  columns: {
    flex: 1,
    flexDirection: 'row',
    gap: tvSpacing.large * 2,
  },
  column: {
    flex: 1,
    gap: tvSpacing.medium,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
  },
  accountTexts: {
    flex: 1,
    gap: 2,
  },
  accountName: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '700',
  },
  accountEmail: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  group: {
    gap: tvSpacing.small,
  },
  syncSummary: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
  },
  groupTitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
});
