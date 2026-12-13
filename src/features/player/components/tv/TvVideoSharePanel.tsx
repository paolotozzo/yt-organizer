import { Image } from 'expo-image';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { createVideoQrCodeUri } from '@/features/player/videoQrCode';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvPlayerSidePanel } from './TvPlayerSidePanel';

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
    <TvPlayerSidePanel closeLabel="Close sharing" onClose={onClose}>
      <View style={styles.content}>
        <Text style={styles.title}>Share</Text>
        <Text style={styles.instructions}>
          Scan the code with your phone’s camera to open the video there or send it to someone.
        </Text>
        <Image
          source={qrCodeUri}
          accessibilityLabel={`QR code with the link to ${video.title}`}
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
