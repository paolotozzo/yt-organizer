import { Image } from 'expo-image';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { createVideoQrCodeUri } from '@/features/player/videoQrCode';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvPlayerSidePanel } from './TvPlayerSidePanel';
import { i18n } from '@/i18n/i18n';

type TvVideoSharePanelProps = {
  video: QueuedVideo;
  onClose: () => void;
};

/**
 * The video's YouTube link as a QR code beside the shrunk video. A TV has no apps to share with,
 * so a phone scans the code and opens or sends the link from there.
 */
export function TvVideoSharePanel({ video, onClose }: TvVideoSharePanelProps) {
  const qrCodeUri = useMemo(() => createVideoQrCodeUri(video.videoId), [video.videoId]);

  return (
    <TvPlayerSidePanel closeLabel={i18n.t('player.closeSharing')} onClose={onClose}>
      <View style={styles.content}>
        <Text style={styles.title}>{i18n.t('player.share')}</Text>
        <Text style={styles.instructions}>
          {i18n.t('player.shareInstructions')}
        </Text>
        <Image
          source={qrCodeUri}
          accessibilityLabel={i18n.t('player.qrCodeLabel', { title: video.title })}
          style={styles.qrCode}
          contentFit="contain"
        />
        <Text style={styles.videoTitle} numberOfLines={2}>
          {video.title}
        </Text>
      </View>
    </TvPlayerSidePanel>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: tvSpacing.medium,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '800',
  },
  instructions: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    lineHeight: 21,
  },
  qrCode: {
    width: '100%',
    aspectRatio: 1,
  },
  videoTitle: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
});
