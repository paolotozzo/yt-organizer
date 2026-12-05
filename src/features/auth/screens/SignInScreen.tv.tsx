import { StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { useAuth } from '@/features/auth/AuthProvider';
import type { DeviceCodePrompt } from '@/features/auth/authSession';
import {
  PRIVACY_POLICY_DISPLAY_URL,
  TERMS_OF_USE_DISPLAY_URL,
  YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL,
} from '@/features/settings/settingsLinks';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

/**
 * Sign-in on Google TV: typing a password with a remote is painful, so the TV shows a short code
 * and the person approves the sign-in on their phone at google.com/device.
 */
export function SignInScreen() {
  const { errorMessage, deviceCodePrompt, signIn, cancelSignIn } = useAuth();

  return (
    <View style={styles.screen}>
      <View style={styles.intro}>
        <Text style={styles.title}>VidBento</Text>
        <Text style={styles.subtitle}>Organize the channels you follow into topics.</Text>
        <TvLegalAgreementNote />
      </View>

      <View style={styles.panel}>
        {deviceCodePrompt ? (
          <DeviceCodeInstructions prompt={deviceCodePrompt} onCancel={cancelSignIn} />
        ) : (
          <>
            <Text style={styles.panelText}>
              Sign in with your Google account. You will approve it on your phone.
            </Text>
            <Text style={styles.permissionText}>
              Google will ask you to let VidBento manage your YouTube account. It uses this only
              to list the channels you follow and your playlists, and to save a video to one of
              your playlists when you ask.
              It never posts, comments, subscribes or deletes anything.
            </Text>
            {errorMessage ? <Text style={styles.errorMessage}>{errorMessage}</Text> : null}
            <TvButton
              label="Sign in with your phone"
              iconName="cellphone-key"
              onPress={signIn}
              hasTVPreferredFocus
            />
          </>
        )}
      </View>
    </View>
  );
}

/**
 * YouTube's API policies (III.A.1 and III.A.2) require users to agree to the privacy policy and
 * to YouTube's Terms of Service before signing in. A TV has no browser to open them in, so the
 * addresses are shown to read on another device.
 */
function TvLegalAgreementNote() {
  return (
    <Text style={styles.legalNote}>
      {`By signing in, you agree to the VidBento Terms of use (${TERMS_OF_USE_DISPLAY_URL}) and ` +
        `Privacy policy (${PRIVACY_POLICY_DISPLAY_URL}), and to the YouTube Terms of Service ` +
        `(${YOUTUBE_TERMS_OF_SERVICE_DISPLAY_URL}).`}
    </Text>
  );
}

function DeviceCodeInstructions({
  prompt,
  onCancel,
}: {
  prompt: DeviceCodePrompt;
  onCancel: () => void;
}) {
  const now = useCurrentTime();
  const minutesLeft = Math.max(0, Math.ceil((prompt.expiresAt - now) / 60_000));

  return (
    <>
      <Text style={styles.panelText}>On your phone or computer, go to</Text>
      <Text style={styles.verificationUrl}>{formatVerificationUrl(prompt.verificationUrl)}</Text>
      <Text style={styles.panelText}>and enter this code:</Text>
      <Text style={styles.userCode} accessibilityLabel={`Code ${prompt.userCode.split('').join(' ')}`}>
        {prompt.userCode}
      </Text>
      <Text style={styles.hint}>
        Waiting for you to approve… The code works for {minutesLeft} more{' '}
        {minutesLeft === 1 ? 'minute' : 'minutes'}.
      </Text>
      <TvButton label="Cancel" onPress={onCancel} hasTVPreferredFocus />
    </>
  );
}

/** "https://www.google.com/device" reads better on screen as "google.com/device". */
function formatVerificationUrl(verificationUrl: string): string {
  return verificationUrl.replace(/^https?:\/\/(www\.)?/, '');
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.large * 2,
    paddingHorizontal: tvSpacing.screenHorizontal * 2,
    paddingVertical: tvSpacing.screenVertical,
    backgroundColor: colors.background,
  },
  intro: {
    flex: 1,
    gap: tvSpacing.medium,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.display,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
    lineHeight: 26,
  },
  panel: {
    flex: 1,
    gap: tvSpacing.medium,
    padding: tvSpacing.large,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  panelText: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
  permissionText: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    lineHeight: 24,
  },
  verificationUrl: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '700',
  },
  userCode: {
    color: colors.accent,
    fontSize: tvFontSizes.display,
    fontWeight: '800',
    letterSpacing: 4,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  errorMessage: {
    color: colors.danger,
    fontSize: tvFontSizes.body,
  },
  legalNote: {
    marginTop: tvSpacing.medium,
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    lineHeight: 24,
  },
});
