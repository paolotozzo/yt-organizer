import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentSwitch } from '@/components/AccentSwitch';
import { Avatar } from '@/components/Avatar';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import type { AuthenticatedUser } from '@/features/auth/authSession';
import { useSyncConnectionCheck } from '@/features/sync/useSyncConnectionCheck';
import { colors, spacing } from '@/theme/colors';
import { openWebPage } from '@/utils/openWebPage';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';

import { RowChevron } from '../components/RowChevron';
import { SettingsRow } from '../components/SettingsRow';
import { SettingsSection } from '../components/SettingsSection';
import { DELETE_DATA_ACTION, DISCONNECT_ACCOUNT_ACTION } from '../accountActions';
import { LEGAL_LINKS } from '../settingsLinks';
import { useSettingsScreen } from '../useSettingsScreen';

const ACCOUNT_AVATAR_SIZE = 56;

/**
 * The signed-in account and what can be done with it, the Hide Shorts choice, and About: the
 * app version, open-source licenses and the policies the app follows.
 */
export function SettingsScreen() {
  const settings = useSettingsScreen();
  const syncCheck = useSyncConnectionCheck();
  const contentBottomPadding = useNavigationBarClearance(spacing.extraLarge);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenTopBar title="Settings" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: contentBottomPadding }]}
      >
        {settings.user ? <AccountSummary user={settings.user} /> : null}

        <SettingsSection title="Account">
          <SettingsRow
            iconName="cached"
            label="Clear cached data"
            detail={
              settings.isReloadingSubscriptions
                ? 'Reloading your subscriptions…'
                : 'Reloads your subscriptions from YouTube. Topics and lists are kept.'
            }
            isDisabled={settings.isReloadingSubscriptions}
            onPress={settings.clearCachedData}
          />
          <SettingsRow
            iconName={DELETE_DATA_ACTION.iconName}
            label={DELETE_DATA_ACTION.label}
            detail={DELETE_DATA_ACTION.description}
            onPress={settings.deleteMyData}
          />
          <SettingsRow
            iconName={DISCONNECT_ACCOUNT_ACTION.iconName}
            label={DISCONNECT_ACCOUNT_ACTION.label}
            detail={
              settings.isDisconnecting ? 'Disconnecting…' : DISCONNECT_ACCOUNT_ACTION.description
            }
            tone="danger"
            isDisabled={settings.isDisconnecting}
            onPress={settings.disconnectAccount}
          />
          <SettingsRow
            iconName="logout"
            label="Sign out"
            tone="danger"
            onPress={settings.signOut}
          />
        </SettingsSection>

        <SettingsSection title="Videos">
          <SettingsRow
            iconName="filmstrip-box-multiple"
            label="Hide Shorts"
            detail="Applies to every video list."
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.isHidingShorts }}
            onPress={() => settings.setIsHidingShorts(!settings.isHidingShorts)}
            trailing={
              <AccentSwitch isOn={settings.isHidingShorts} onToggle={settings.setIsHidingShorts} />
            }
          />
        </SettingsSection>

        <SettingsSection title="Sync test">
          <SettingsRow
            iconName="cloud-sync-outline"
            label={`Check cloud sync: ${syncCheck.statusLabel}`}
            detail={syncCheck.summary ?? 'Signs in to Firebase and saves a test record.'}
            isDisabled={syncCheck.isRunning}
            onPress={syncCheck.runCheck}
          />
        </SettingsSection>

        <SettingsSection title="About">
          <SettingsRow
            iconName="information-outline"
            label="Version"
            detail={settings.appVersion}
          />
          <SettingsRow
            iconName="license"
            label="Open-source licenses"
            onPress={() => router.push('/settings/open-source-licenses')}
            trailing={<RowChevron />}
          />
          {LEGAL_LINKS.map(({ label, iconName, url }) => (
            <SettingsRow
              key={label}
              iconName={iconName}
              label={label}
              isComingSoon={url === null}
              onPress={url ? () => openWebPage(url) : undefined}
              trailing={<RowChevron opensOutsideApp />}
            />
          ))}
        </SettingsSection>
      </ScrollView>
      <NavigationBarScrim />
    </SafeAreaView>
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: spacing.large,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.small,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingHorizontal: spacing.small,
  },
  accountTexts: {
    flex: 1,
    gap: 2,
  },
  accountName: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  accountEmail: {
    color: colors.textSecondary,
    fontSize: 14,
  },
});
