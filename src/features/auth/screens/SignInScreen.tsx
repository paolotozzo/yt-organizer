import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import {
  PRIVACY_POLICY_URL,
  TERMS_OF_USE_URL,
  YOUTUBE_TERMS_OF_SERVICE_URL,
} from '@/features/settings/settingsLinks';
import { colors, spacing } from '@/theme/colors';
import { openWebPage } from '@/utils/openWebPage';
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

export function SignInScreen() {
  const { isDesktop } = useDesktopLayout();

  if (isDesktop) {
    return (
      <SafeAreaView style={[styles.container, styles.desktopContainer]}>
        <View style={styles.desktopCard}>
          <Image source={VIDBENTO_LOGO} style={styles.desktopLogo} />
          <SignInIntro isCentered />
          <SignInActions />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <SignInIntro />
      </View>
      <SignInActions />
    </SafeAreaView>
  );
}

function SignInIntro({ isCentered = false }: { isCentered?: boolean }) {
  const { t } = useTranslation();
  const textAlignment = isCentered ? styles.centeredText : null;

  return (
    <View style={styles.intro}>
      <Text style={[styles.title, textAlignment]}>VidBento</Text>
      <Text style={[styles.subtitle, textAlignment]}>{t('auth.signIn.subtitlePhone')}</Text>
    </View>
  );
}

function SignInActions() {
  const { t } = useTranslation();
  const { status, errorMessage, signIn } = useAuth();

  return (
    <View style={styles.footer}>
      <Text style={styles.permissionsNote}>{t('auth.signIn.permissionsPhone')}</Text>

      {errorMessage ? <Text style={styles.errorMessage}>{errorMessage}</Text> : null}

      <PrimaryButton
        label={t('auth.signIn.continueWithGoogle')}
        onPress={signIn}
        isLoading={status === 'signingIn'}
      />

      <LegalAgreementNote />
    </View>
  );
}

/**
 * YouTube's API policies (III.A.1 and III.A.2) require users to agree to the privacy policy and
 * to YouTube's Terms of Service before they use the app, so the links sit next to the button.
 */
function LegalAgreementNote() {
  return (
    <Text style={styles.legalNote}>
      <Trans
        i18nKey="auth.signIn.legalPhone"
        components={{
          terms: <LegalLink url={TERMS_OF_USE_URL} />,
          privacy: <LegalLink url={PRIVACY_POLICY_URL} />,
          youtube: <LegalLink url={YOUTUBE_TERMS_OF_SERVICE_URL} />,
        }}
      />
    </Text>
  );
}

/** The link's words come from the translation, as Trans's children. */
function LegalLink({ url, children }: { url: string; children?: ReactNode }) {
  return (
    <Text style={styles.legalLink} accessibilityRole="link" onPress={() => openWebPage(url)}>
      {children}
    </Text>
  );
}

const VIDBENTO_LOGO = require('../../../../assets/vidbento-logo.png');

/** Wide enough for the permissions note to read as a short paragraph. */
const DESKTOP_SIGN_IN_CARD_WIDTH = 480;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.large,
    paddingBottom: spacing.large,
  },
  hero: {
    flex: 1,
    justifyContent: 'center',
  },
  intro: {
    gap: spacing.medium,
  },
  desktopContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.large,
  },
  desktopCard: {
    width: '100%',
    maxWidth: DESKTOP_SIGN_IN_CARD_WIDTH,
    gap: spacing.large * 1.5,
    padding: spacing.large * 2,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  desktopLogo: {
    width: 56,
    height: 56,
    alignSelf: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 40,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 18,
    lineHeight: 26,
  },
  footer: {
    gap: spacing.medium,
  },
  permissionsNote: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  errorMessage: {
    color: colors.danger,
    fontSize: 14,
    textAlign: 'center',
  },
  legalNote: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  legalLink: {
    color: colors.textPrimary,
    textDecorationLine: 'underline',
  },
});
