import { StyleSheet, Text, View } from 'react-native';

import { PillButton } from '@/components/PillButton';
import { colors, spacing } from '@/theme/colors';

type PlaybackUnavailableNoticeProps = {
  /** Whether the uploader turned off playing outside YouTube, rather than another failure. */
  isEmbeddingRefused: boolean;
  onOpenInYoutube: () => void;
};

/** Takes the player's place when a video can't play here, with a way to watch it on YouTube. */
export function PlaybackUnavailableNotice({
  isEmbeddingRefused,
  onOpenInYoutube,
}: PlaybackUnavailableNoticeProps) {
  return (
    <View style={styles.frame}>
      <Text style={styles.message}>
        {isEmbeddingRefused
          ? 'The creator only allows this video to play on YouTube.'
          : 'This video could not play here.'}
      </Text>
      <PillButton iconName="open-in-new" label="Open in YouTube" onPress={onOpenInYoutube} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 16 / 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.medium,
    padding: spacing.large,
    backgroundColor: colors.videoBackdrop,
  },
  message: {
    color: colors.textPrimary,
    fontSize: 15,
    textAlign: 'center',
  },
});
