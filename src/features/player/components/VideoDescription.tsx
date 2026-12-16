import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { splitDescriptionTimestamps } from '@/features/player/descriptionTimestamps';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type VideoDescriptionProps = {
  description: string;
  /** Called when a timestamp such as "4:05" is tapped, with its time in seconds. */
  onTimestampPress: (seconds: number) => void;
};

const COLLAPSED_LINE_COUNT = 3;
/** Roughly what fits in the collapsed lines on a phone; longer text gets a "Show more". */
const COLLAPSED_CHARACTER_COUNT = 150;

/**
 * The description in a card that opens on tap. Timestamps the creator listed, usually
 * chapters, jump the player to that moment.
 */
export function VideoDescription({ description, onTimestampPress }: VideoDescriptionProps) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const trimmedDescription = description.trim();
  const segments = useMemo(
    () => splitDescriptionTimestamps(trimmedDescription),
    [trimmedDescription],
  );
  const isLongerThanCollapsed =
    trimmedDescription.length > COLLAPSED_CHARACTER_COUNT ||
    trimmedDescription.split('\n').length > COLLAPSED_LINE_COUNT;

  if (segments.length === 0) {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isExpanded ? t('channels.collapseDescription') : t('channels.expandDescription')}
      onPress={() => setIsExpanded((wasExpanded) => !wasExpanded)}
      style={styles.card}
    >
      <Text
        style={styles.description}
        numberOfLines={isExpanded ? undefined : COLLAPSED_LINE_COUNT}
      >
        {segments.map((segment, index) =>
          segment.kind === 'timestamp' ? (
            <Text
              key={index}
              style={styles.timestamp}
              accessibilityRole="link"
              onPress={() => onTimestampPress(segment.seconds)}
            >
              {segment.text}
            </Text>
          ) : (
            segment.text
          ),
        )}
      </Text>
      {isLongerThanCollapsed ? (
        <Text style={styles.toggle}>{isExpanded ? t('channels.showLess') : t('channels.showMore')}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  description: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  timestamp: {
    color: colors.accent,
    fontWeight: '600',
  },
  toggle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
});
