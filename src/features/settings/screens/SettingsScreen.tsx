import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentSwitch } from '@/components/AccentSwitch';
import { Avatar } from '@/components/Avatar';
import { NavigationBarScrim } from '@/components/NavigationBarScrim';
import { ScreenTopBar } from '@/components/ScreenTopBar';
import type { AuthenticatedUser } from '@/features/auth/authSession';
import { openProScreen } from '@/features/pro/openProScreen';
import { useProStatus } from '@/features/pro/useProStatus';
import { useCloudSyncSummary } from '@/features/sync/useCloudSyncSummary';
import { useDesktopReadingPadding } from '@/features/layout/useDesktopReadingPadding';
import { colors, spacing } from '@/theme/colors';
import { openWebPage } from '@/utils/openWebPage';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';

import { LanguageSettingRow } from '../components/LanguageSettingRow';
import { RowChevron } from '../components/RowChevron';
import { SettingsRow } from '../components/SettingsRow';
import { SettingsSection } from '../components/SettingsSection';
import { DELETE_DATA_ACTION, DISCONNECT_ACCOUNT_ACTION } from '../accountActions';
import { LEGAL_LINKS } from '../settingsLinks';
import { useSettingsScreen } from '../useSettingsScreen';
import { useTranslation } from 'react-i18next';

const ACCOUNT_AVATAR_SIZE = 56;

/**
 * The signed-in account and what can be done with it, the Hide Shorts choice, sync, and About: the
 * app version, open-source licenses and the policies the app follows.
 */
export function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettingsScreen();
  const sync = useCloudSyncSummary();
  const proStatus = useProStatus();
  const contentBottomPadding = useNavigationBarClearance(spacing.extraLarge);

  const readingPadding = useDesktopReadingPadding();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={readingPadding}>
        <ScreenTopBar title={t('settings.title')} />
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: contentBottomPadding },
          readingPadding,
        ]}
      >
        {settings.user ? <AccountSummary user={settings.user} /> : null}

        <SettingsSection title={t('pro.title')}>
          <SettingsRow
            iconName="star-four-points-outline"
            label={proStatus.label}
            onPress={openProScreen}
            trailing={<RowChevron />}
          />
        </SettingsSection>

        <SettingsSection title={t('settings.sections.account')}>
          <SettingsRow
            iconName="cached"
            label={t('settings.clearCache.label')}
            detail={
              settings.isReloadingSubscriptions
                ? t('settings.clearCache.reloading')
                : t('settings.clearCache.description')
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
              settings.isDisconnecting
                ? t('settings.disconnecting')
                : DISCONNECT_ACCOUNT_ACTION.description
            }
            tone="danger"
            isDisabled={settings.isDisconnecting}
            onPress={settings.disconnectAccount}
          />
          <SettingsRow
            iconName="logout"
            label={t('settings.signOut')}
            tone="danger"
            onPress={settings.signOut}
          />
        </SettingsSection>

        <SettingsSection title={t('settings.sections.videos')}>
          <SettingsRow
            iconName="filmstrip-box-multiple"
            label={t('common.hideShorts')}
            detail={t('settings.hideShortsDescription')}
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.isHidingShorts }}
            onPress={() => settings.setIsHidingShorts(!settings.isHidingShorts)}
            trailing={
              <AccentSwitch isOn={settings.isHidingShorts} onToggle={settings.setIsHidingShorts} />
            }
          />
        </SettingsSection>

        <SettingsSection title={t('settings.sections.language')}>
          <LanguageSettingRow />
        </SettingsSection>

        <SettingsSection title={t('settings.sections.sync')}>
          <SettingsRow
            iconName="cloud-sync-outline"
            label={t('settings.syncLabel', { state: sync.stateLabel })}
            detail={sync.detail}
            onPress={sync.retry ?? undefined}
          />
        </SettingsSection>

        <SettingsSection title={t('settings.sections.about')}>
          <SettingsRow
            iconName="information-outline"
            label={t('settings.version')}
            detail={settings.appVersion}
          />
          <SettingsRow
            iconName="license"
            label={t('settings.licenses.title')}
            onPress={() => router.push('/settings/open-source-licenses')}
            trailing={<RowChevron />}
          />
          {LEGAL_LINKS.map(({ label, iconName, url }) => (
            <SettingsRow
              key={iconName}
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
