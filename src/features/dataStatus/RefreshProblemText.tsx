import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import type { YoutubeResourceProblem } from '@/features/youtube/youtubeResource';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { describeResourceProblem, type ListedThings } from './describeDataStatus';

type RefreshProblemTextProps = {
  problem: YoutubeResourceProblem | null;
  listedThings: ListedThings;
  style?: StyleProp<TextStyle>;
};

/** Above a list that couldn't be refreshed: from when the things it shows are. */
export function RefreshProblemText({ problem, listedThings, style }: RefreshProblemTextProps) {
  const now = useCurrentTime();
  const description = describeResourceProblem(problem, listedThings, now);

  return description ? <Text style={[styles.text, style]}>{description}</Text> : null;
}

const styles = StyleSheet.create({
  text: {
    color: colors.warning,
    fontSize: 13,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
  },
});
