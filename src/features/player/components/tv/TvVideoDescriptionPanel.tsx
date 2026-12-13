import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useTVEventHandler,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TVRemoteEvent,
} from 'react-native';

import { describeStatistics } from '@/features/player/components/VideoSummary';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** Up and down scroll the description by this share of its visible height, as YouTube does. */
const SCROLL_STEP_SHARE = 0.33;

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
 * title, counts and date, channel, then the whole description. Up and down scroll it, and Back
 * closes it. The panel is the only thing the focus can reach while it is open.
 */
export function TvVideoDescriptionPanel({
  video,
  description,
  hasDescriptionFailed,
  now,
  onClose,
}: TvVideoDescriptionPanelProps) {
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { handleLayout, handleContentSizeChange, handleScroll } = useStepScrolling(scrollViewRef);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const trimmedDescription = description?.trim();

  return (
    <View style={styles.panel}>
      {/* Holds the focus, so the remote's up and down reach the scrolling below. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close description"
        hasTVPreferredFocus
        onPress={onClose}
        style={styles.focusHolder}
      />
      <ScrollView
        ref={scrollViewRef}
        onLayout={handleLayout}
        onContentSizeChange={handleContentSizeChange}
        onScroll={handleScroll}
        scrollEventThrottle={100}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.title}>{video.title}</Text>
        <Text style={styles.statistics}>{describeStatistics(video, now)}</Text>
        <Text style={styles.channel}>{video.channelTitle}</Text>
        <Text style={styles.heading}>Description</Text>
        <Text style={trimmedDescription ? styles.description : styles.placeholder}>
          {describeText(trimmedDescription, hasDescriptionFailed)}
        </Text>
      </ScrollView>
    </View>
  );
}

function describeText(description: string | undefined, hasFailed: boolean): string {
  if (description === undefined) {
    return hasFailed ? "Couldn't load the description. Try again later." : 'Loading…';
  }

  return description.length > 0 ? description : 'This video has no description.';
}

type ScrollViewRef = RefObject<ComponentRef<typeof ScrollView> | null>;

/** Scrolls a ScrollView by a large step on each press of up or down. */
function useStepScrolling(scrollViewRef: ScrollViewRef) {
  const offsetRef = useRef(0);
  const [visibleHeight, setVisibleHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);

  const handleRemoteEvent = useCallback(
    (event: TVRemoteEvent) => {
      const direction = event.eventType === 'down' ? 1 : event.eventType === 'up' ? -1 : 0;

      // A press is reported on release; a held button repeats it.
      if (direction === 0 || Number(event.eventKeyAction) === 0) {
        return;
      }

      const maxOffset = Math.max(0, contentHeight - visibleHeight);
      const step = visibleHeight * SCROLL_STEP_SHARE;
      const nextOffset = Math.min(maxOffset, Math.max(0, offsetRef.current + direction * step));
      offsetRef.current = nextOffset;
      scrollViewRef.current?.scrollTo({ y: nextOffset, animated: true });
    },
    [contentHeight, scrollViewRef, visibleHeight],
  );

  useTVEventHandler(handleRemoteEvent);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setVisibleHeight(event.nativeEvent.layout.height);
  }, []);
  const handleContentSizeChange = useCallback((_width: number, height: number) => {
    setContentHeight(height);
  }, []);
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = event.nativeEvent.contentOffset.y;
  }, []);

  return { handleLayout, handleContentSizeChange, handleScroll };
}

const styles = StyleSheet.create({
  panel: {
    width: '34%',
    paddingVertical: tvSpacing.screenVertical,
    paddingRight: tvSpacing.screenHorizontal,
    paddingLeft: tvSpacing.medium,
    backgroundColor: colors.background,
  },
  focusHolder: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
  },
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
