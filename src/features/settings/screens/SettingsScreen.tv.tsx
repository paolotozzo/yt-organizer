import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import type { AuthenticatedUser } from '@/features/auth/authSession';
import { openProScreen } from '@/features/pro/openProScreen';
import { useProStatus } from '@/features/pro/useProStatus';
import { useCloudSyncSummary } from '@/features/sync/useCloudSyncSummary';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvLanguageSettingRow } from '../components/tv/TvLanguageSettingRow';
import { TvSettingsRow } from '../components/tv/TvSettingsRow';
import { DELETE_DATA_ACTION, DISCONNECT_ACCOUNT_ACTION } from '../accountActions';
import { LEGAL_LINKS } from '../settingsLinks';
import { useSettingsScreen } from '../useSettingsScreen';
import { useTranslation } from 'react-i18next';

const ACCOUNT_AVATAR_SIZE = 48;

/**
 * Settings on Google TV, in two columns that fit the screen without scrolling: the account and
 * its actions on the left, About on the right. The TV has no web browser, so policies show
 * their address to visit on a phone instead of opening.
 */
export function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettingsScreen();
  const sync = useCloudSyncSummary();
  const proStatus = useProStatus();

  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        {t('settings.title')}
      </Text>
      <View style={styles.columns}>
        <View style={styles.column}>
          {settings.user ? <AccountSummary user={settings.user} /> : null}
          <SettingsGroup title={t('settings.sections.account')}>
            <TvSettingsRow
              iconName="filmstrip-box-multiple"
              label={t('common.hideShorts')}
              value={settings.isHidingShorts ? t('settings.on') : t('settings.off')}
              accessibilityRole="switch"
              accessibilityState={{ checked: settings.isHidingShorts }}
              onPress={() => settings.setIsHidingShorts(!settings.isHidingShorts)}
              hasTVPreferredFocus
            />
            <TvSettingsRow
              iconName="cached"
              label={t('settings.clearCache.label')}
              value={settings.isReloadingSubscriptions ? t('settings.clearCache.reloadingShort') : undefined}
              // Stays focusable while reloading, so the focus doesn't jump away from it.
              onPress={settings.isReloadingSubscriptions ? () => {} : settings.clearCachedData}
            />
            <TvSettingsRow iconName="logout" label={t('settings.signOut')} onPress={settings.signOut} />
            <TvSettingsRow
              iconName={DELETE_DATA_ACTION.iconName}
              label={DELETE_DATA_ACTION.label}
              onPress={settings.deleteMyData}
            />
            <TvSettingsRow
              iconName={DISCONNECT_ACCOUNT_ACTION.iconName}
              label={DISCONNECT_ACCOUNT_ACTION.label}
              value={settings.isDisconnecting ? t('settings.disconnecting') : undefined}
              // Stays focusable while disconnecting, so the focus doesn't jump away from it.
              onPress={settings.isDisconnecting ? () => {} : settings.disconnectAccount}
            />
          </SettingsGroup>
          <SettingsGroup title={t('settings.sections.language')}>
            <TvLanguageSettingRow />
          </SettingsGroup>
        </View>

        <View style={styles.column}>
          <SettingsGroup title={t('pro.title')}>
            <TvSettingsRow
              iconName="star-four-points-outline"
              label={t('pro.title')}
              value={proStatus.label}
              onPress={openProScreen}
            />
          </SettingsGroup>
          <SettingsGroup title={t('settings.sections.sync')}>
            <TvSettingsRow
              iconName="cloud-sync-outline"
              label={t('settings.sync')}
              value={sync.stateLabel}
              // Stays focusable when there is nothing to retry, so the focus doesn't skip it.
              onPress={sync.retry ?? (() => {})}
            />
            <Text style={styles.syncSummary}>{sync.detail}</Text>
          </SettingsGroup>
          <SettingsGroup title={t('settings.sections.about')}>
            <TvSettingsRow
              iconName="information-outline"
              label={t('settings.version')}
              value={settings.appVersion}
            />
            <TvSettingsRow
              iconName="license"
              label={t('settings.licenses.title')}
              onPress={() => router.push('/settings/open-source-licenses')}
            />
            {LEGAL_LINKS.map(({ label, iconName, displayUrl }) => (
              <TvSettingsRow
                key={iconName}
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
