import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Trans, useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';

type ChannelTopicsHintDesktopProps = {
  onDismiss: () => void;
};

const PANEL_MAX_WIDTH = 460;

/**
 * The tip on putting channels into topics for the web app's desktop Channels, shown in the empty
 * area beside the channel list. Phones have ChannelTopicsHint.
 */
export function ChannelTopicsHintPanel({ onDismiss }: ChannelTopicsHintDesktopProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.panel} accessibilityRole="summary">
      <MaterialCommunityIcons name="lightbulb-on-outline" size={32} color={colors.accent} />
      <Text style={styles.panelTitle}>{t('inbox.topicsHint.title')}</Text>
      <View style={styles.steps}>
        <View style={styles.step}>
          <MaterialCommunityIcons
            name="checkbox-multiple-marked-outline"
            size={20}
            color={colors.textSecondary}
          />
          <SelectText />
        </View>
        <View style={styles.step}>
          <MaterialCommunityIcons name="plus" size={20} color={colors.textSecondary} />
          <PlusText />
        </View>
      </View>
      <PrimaryButton
        label={t('common.gotIt')}
        variant="outlined"
        onPress={onDismiss}
        style={styles.button}
      />
    </View>
  );
}

/** The same tip above the list, for a desktop window too narrow for an area beside it. */
export function ChannelTopicsHintBanner({ onDismiss }: ChannelTopicsHintDesktopProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.banner} accessibilityRole="summary">
      <MaterialCommunityIcons name="lightbulb-on-outline" size={24} color={colors.accent} />
      <View style={styles.bannerText}>
        <Text style={styles.bannerTitle}>{t('inbox.topicsHint.title')}</Text>
        <SelectText />
        <PlusText />
      </View>
      <PrimaryButton
        label={t('common.gotIt')}
        variant="outlined"
        onPress={onDismiss}
        style={styles.button}
      />
    </View>
  );
}

function SelectText() {
  return (
    <Text style={styles.body}>
      <Trans
        i18nKey="inbox.topicsHint.selectWithMouse"
        components={{ bold: <Text style={styles.emphasis} /> }}
      />
    </Text>
  );
}

function PlusText() {
  return (
    <Text style={styles.body}>
      <Trans
        i18nKey="inbox.topicsHint.plusWithMouse"
        components={{ bold: <Text style={styles.emphasis} /> }}
      />
    </Text>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: '100%',
    maxWidth: PANEL_MAX_WIDTH,
    marginTop: spacing.medium,
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.large,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  panelTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  steps: {
    alignSelf: 'stretch',
    gap: spacing.medium,
  },
  step: {
    flexDirection: 'row',
    gap: spacing.medium,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  bannerText: {
    flex: 1,
    gap: spacing.extraSmall,
  },
  bannerTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  emphasis: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  button: {
    minHeight: 40,
  },
});
