import { memo, type ReactNode, type Ref } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { i18n } from '@/i18n/i18n';

export const TV_CHANNEL_ROW_HEIGHT = 40;
const AVATAR_SIZE = 26;
const NEW_UPLOADS_DOT_SIZE = 7;

type TvChannelRowFrameProps = {
  accessibilityLabel: string;
  /** Whose videos the preview shows, marked with a tint while the focus is elsewhere. */
  isSelected: boolean;
  onFocus: () => void;
  onPress: () => void;
  /** Called with the row's view, e.g. to make it a focus destination. */
  viewRef?: Ref<TvFocusableView>;
  renderIcon: () => ReactNode;
  label: string;
  /** What sits at the row's end, such as a dot for new uploads or a count. */
  renderTrailing: (isFocused: boolean) => ReactNode;
};

/** One line of the channel list: filled with the accent when focused, tinted when selected. */
function TvChannelRowFrame({
  accessibilityLabel,
  isSelected,
  onFocus,
  onPress,
  viewRef,
  renderIcon,
  label,
  renderTrailing,
}: TvChannelRowFrameProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isSelected }}
      ref={viewRef}
      onFocus={onFocus}
      onPress={onPress}
      style={({ focused }) => [
        styles.row,
        isSelected && styles.selectedRow,
        focused && styles.focusedRow,
      ]}
    >
      {({ focused }) => (
        <>
          {renderIcon()}
          <Text
            style={[
              styles.label,
              isSelected && styles.selectedLabel,
              focused && styles.focusedLabel,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {renderTrailing(focused)}
        </>
      )}
    </Pressable>
  );
}

type TvChannelListRowProps = {
  channel: SubscribedChannel;
  isSelected: boolean;
  onFocusChannel: (channelId: string) => void;
  onPressChannel: (channelId: string) => void;
  viewRef?: Ref<TvFocusableView>;
};

/** A channel in the list: avatar, name and a dot when YouTube counts new uploads. */
export const TvChannelListRow = memo(function TvChannelListRow({
  channel,
  isSelected,
  onFocusChannel,
  onPressChannel,
  viewRef,
}: TvChannelListRowProps) {
  const hasNewUploads = channel.newItemCount > 0;

  return (
    <TvChannelRowFrame
      accessibilityLabel={
        hasNewUploads
          ? i18n.t('inbox.channelNewLabel', { channel: channel.title, count: channel.newItemCount })
          : channel.title
      }
      isSelected={isSelected}
      onFocus={() => onFocusChannel(channel.channelId)}
      onPress={() => onPressChannel(channel.channelId)}
      viewRef={viewRef}
      renderIcon={() => (
        <Avatar imageUrl={channel.thumbnailUrl} name={channel.title} size={AVATAR_SIZE} />
      )}
      label={channel.title}
      renderTrailing={(isFocused) =>
        hasNewUploads ? <View style={[styles.dot, isFocused && styles.focusedMark]} /> : null
      }
    />
  );
});

type TvLatestUploadsRowProps = {
  label: string;
  newThisWeekCount: number;
  isSelected: boolean;
  onFocus: () => void;
  onPress: () => void;
  viewRef?: Ref<TvFocusableView>;
};

/** The list's first line: every new upload of the channels listed, merged into one feed. */
export const TvLatestUploadsRow = memo(function TvLatestUploadsRow({
  label,
  newThisWeekCount,
  isSelected,
  onFocus,
  onPress,
  viewRef,
}: TvLatestUploadsRowProps) {
  return (
    <TvChannelRowFrame
      accessibilityLabel={
        newThisWeekCount > 0
          ? i18n.t('inbox.newThisWeekLabel', { label, count: newThisWeekCount })
          : label
      }
      isSelected={isSelected}
      onFocus={onFocus}
      onPress={onPress}
      viewRef={viewRef}
      renderIcon={() => (
        <View style={styles.logoCircle}>
          <Image source={VIDBENTO_LOGO} style={styles.logo} />
        </View>
      )}
      label={label}
      renderTrailing={(isFocused) =>
        newThisWeekCount > 0 ? (
          <Text style={[styles.count, isFocused && styles.focusedCount]}>{newThisWeekCount}</Text>
        ) : null
      }
    />
  );
});

const VIDBENTO_LOGO = require('../../../../../assets/vidbento-logo.png');

const styles = StyleSheet.create({
  row: {
    height: TV_CHANNEL_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small + 2,
    paddingHorizontal: tvSpacing.small + 2,
    borderRadius: 12,
  },
  selectedRow: {
    backgroundColor: colors.selectionBackground,
  },
  focusedRow: {
    backgroundColor: colors.accent,
  },
  label: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: tvFontSizes.body - 1,
    fontWeight: '600',
  },
  selectedLabel: {
    color: colors.accent,
  },
  focusedLabel: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  dot: {
    width: NEW_UPLOADS_DOT_SIZE,
    height: NEW_UPLOADS_DOT_SIZE,
    borderRadius: NEW_UPLOADS_DOT_SIZE / 2,
    backgroundColor: colors.accent,
  },
  /** On the accent fill, the dot and count take the label's dark color. */
  focusedMark: {
    backgroundColor: colors.onAccent,
  },
  focusedCount: {
    color: colors.onAccent,
  },
  count: {
    color: colors.accent,
    fontSize: tvFontSizes.body - 1,
    fontWeight: '700',
  },
  logoCircle: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceBorder,
  },
  logo: {
    width: AVATAR_SIZE - 10,
    height: AVATAR_SIZE - 10,
  },
});
