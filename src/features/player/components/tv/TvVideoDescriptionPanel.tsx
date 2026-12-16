import { useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { describeStatistics } from '@/features/player/components/VideoSummary';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvPlayerSidePanel } from './TvPlayerSidePanel';
import { useRemoteScrolling } from './useRemoteScrolling';
import { i18n } from '@/i18n/i18n';

type TvVideoDescriptionPanelProps = {
  video: QueuedVideo;
  /** Undefined while the full description loads, or when it couldn't be fetched. */
  description: string | undefined;
  hasDescriptionFailed: boolean;
  now: number;
  onClose: () => void;
};

/**
 * The video's details beside the shrunk video, like the Description panel of YouTube's TV app:
 * title, counts and date, channel, then the whole description. Up and down scroll it, and OK or
 * Back closes it.
 */
export function TvVideoDescriptionPanel({
  video,
  description,
  hasDescriptionFailed,
  now,
  onClose,
}: TvVideoDescriptionPanelProps) {
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { handleLayout, handleContentSizeChange } = useRemoteScrolling(scrollViewRef);

  const trimmedDescription = description?.trim();

  return (
    <TvPlayerSidePanel onClose={onClose}>
      <ScrollView
        ref={scrollViewRef}
        onLayout={handleLayout}
        onContentSizeChange={handleContentSizeChange}
        // Only useRemoteScrolling moves the text (see there).
        scrollEnabled={false}
      >
        {/*
          The text itself holds the focus. With the focus outside the ScrollView, the first press
          of down moved it onto the ScrollView, and OK no longer closed the panel.
        */}
        <Pressable
          accessibilityHint={i18n.t('player.closesDescription')}
          hasTVPreferredFocus
          onPress={onClose}
          style={styles.content}
        >
          <Text style={styles.title}>{video.title}</Text>
          <Text style={styles.statistics}>{describeStatistics(video, now)}</Text>
          <Text style={styles.channel}>{video.channelTitle}</Text>
          <Text style={styles.heading}>{i18n.t('player.description')}</Text>
          <Text style={trimmedDescription ? styles.description : styles.placeholder}>
            {describeText(trimmedDescription, hasDescriptionFailed)}
          </Text>
        </Pressable>
      </ScrollView>
    </TvPlayerSidePanel>
  );
}

function describeText(description: string | undefined, hasFailed: boolean): string {
  if (description === undefined) {
    return hasFailed ? i18n.t('player.descriptionFailed') : i18n.t('common.loading');
  }

  return description.length > 0 ? description : i18n.t('player.noDescription');
}

const styles = StyleSheet.create({
  content: {
    gap: tvSpacing.small,
    paddingBottom: tvSpacing.large,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title,
    fontWeight: '800',
  },
  statistics: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  channel: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
  heading: {
    marginTop: tvSpacing.small,
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
    fontWeight: '700',
  },
  description: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.body,
    lineHeight: 21,
  },
  placeholder: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
