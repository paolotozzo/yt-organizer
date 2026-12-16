import { StyleSheet, View } from 'react-native';

import { useLatestVideoProgress } from '@/features/player/WatchProgressProvider';
import { getWatchedFraction } from '@/features/player/watchProgress';
import { colors } from '@/theme/colors';
import { i18n } from '@/i18n/i18n';

/**
 * A thin bar along the bottom of a thumbnail showing how much of the video was seen. Place it
 * inside a thumbnail container; it draws nothing for unseen videos. It follows its own video
 * only, so a position reported by the player renders one bar, not every bar on every screen.
 */
export function WatchProgressBar({ videoId }: { videoId: string }) {
  const watchedFraction = getWatchedFraction(useLatestVideoProgress(videoId));
  const watchedPercent = Math.round(watchedFraction * 100);

  if (watchedFraction <= 0) {
    return null;
  }

  return (
    <View
      style={styles.track}
      accessible
      accessibilityLabel={
        watchedFraction >= 1
          ? i18n.t('player.watched')
          : i18n.t('player.percentWatched', { percent: watchedPercent })
      }
    >
      <View style={[styles.fill, { width: `${watchedFraction * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: colors.mediaOverlay,
  },
  fill: {
    height: '100%',
    backgroundColor: colors.accent,
  },
});
