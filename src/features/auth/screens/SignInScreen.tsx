import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  PRIVACY_POLICY_URL,
  TERMS_OF_USE_URL,
  YOUTUBE_TERMS_OF_SERVICE_URL,
} from '@/features/settings/settingsLinks';
import { colors, spacing } from '@/theme/colors';
import { openWebPage } from '@/utils/openWebPage';

export function SignInScreen() {
  const { status, errorMessage, signIn } = useAuth();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.title}>VidBento</Text>
        <Text style={styles.subtitle}>
          Organize the channels you follow into topics, and catch up on their newest videos.
        </Text>
      </View>

      <View style={styles.footer}>
        <Text style={styles.permissionsNote}>
          Google will ask you to let VidBento see your YouTube account, so it can list the
          channels you follow and your playlists, and manage it, so it can save a video to one of
          your playlists when you ask. VidBento never posts, comments, subscribes or deletes
          anything on YouTube.
        </Text>

        {errorMessage ? <Text style={styles.errorMessage}>{errorMessage}</Text> : null}

        <PrimaryButton
          label="Continue with Google"
          onPress={signIn}
          isLoading={status === 'signingIn'}
        />

        <LegalAgreementNote />
      </View>
    </SafeAreaView>
  );
}

/**
 * YouTube's API policies (III.A.1 and III.A.2) require users to agree to the privacy policy and
 * to YouTube's Terms of Service before they use the app, so the links sit next to the button.
 */
function LegalAgreementNote() {
  return (
    <Text style={styles.legalNote}>
      By continuing, you agree to the VidBento{' '}
      <LegalLink label="Terms of use" url={TERMS_OF_USE_URL} /> and{' '}
      <LegalLink label="Privacy policy" url={PRIVACY_POLICY_URL} />, and to the{' '}
      <LegalLink label="YouTube Terms of Service" url={YOUTUBE_TERMS_OF_SERVICE_URL} />.
    </Text>
  );
}

function LegalLink({ label, url }: { label: string; url: string }) {
  return (
    <Text style={styles.legalLink} accessibilityRole="link" onPress={() => openWebPage(url)}>
      {label}
    </Text>
  );
}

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
    gap: spacing.medium,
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
