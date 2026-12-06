import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvChip } from '@/components/tv/TvChip';
import { TvDialog } from '@/components/tv/TvDialog';
import { TvTextField } from '@/components/tv/TvTextField';
import {
  NO_CHANNEL_BROWSER_FILTER,
  type ChannelBrowserFilter,
} from '@/features/inbox/channelBrowser/channelBrowserFilter';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** The "All" chip, which clears the chosen topics. */
const ALL_TOPICS_KEY = 'all';

export type TvTopicChoice = {
  /** A folder id, or UNASSIGNED_TOPIC_KEY. */
  key: string;
  label: string;
  /** Some of its channels have new uploads. */
  hasNewUploads: boolean;
};

type TvChannelSearchDialogProps = {
  topicChoices: readonly TvTopicChoice[];
  /** What the list shows now: the dialog opens with it, to change. */
  appliedFilter: ChannelBrowserFilter;
  onApply: (filter: ChannelBrowserFilter) => void;
  onNewTopic: () => void;
  onClose: () => void;
};

/**
 * Picks what the channel browser lists: keywords, and any number of topics (none means all).
 * Nothing applies until Show channels; Back closes the dialog and keeps the list as it was.
 * Mounted only while open, so each opening starts from the list's filter.
 */
export function TvChannelSearchDialog({
  topicChoices,
  appliedFilter,
  onApply,
  onNewTopic,
  onClose,
}: TvChannelSearchDialogProps) {
  const [query, setQuery] = useState(appliedFilter.query);
  const [topicKeys, setTopicKeys] = useState<readonly string[]>(appliedFilter.topicKeys);
  // The dialog opens on the topics, not on the keywords field: a field focused as a window opens
  // brings up the TV's keyboard on its own. The field is one press up, and OK opens the keyboard.
  const [initiallyFocusedTopicKey] = useState(() => appliedFilter.topicKeys[0] ?? ALL_TOPICS_KEY);

  function toggleTopic(topicKey: string) {
    setTopicKeys((keys) =>
      keys.includes(topicKey) ? keys.filter((key) => key !== topicKey) : [...keys, topicKey],
    );
  }

  function clear() {
    setQuery(NO_CHANNEL_BROWSER_FILTER.query);
    setTopicKeys(NO_CHANNEL_BROWSER_FILTER.topicKeys);
  }

  function apply() {
    onApply({ topicKeys, query: query.trim() });
  }

  return (
    <TvDialog isVisible title="Find channels" onClose={onClose}>
      <TvTextField
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={apply}
        placeholder="Channel name"
        accessibilityLabel="Channel name"
        iconName="magnify"
        style={styles.field}
      />

      <Text style={styles.sectionLabel}>TOPICS</Text>
      <ScrollView style={styles.topics} contentContainerStyle={styles.topicsContent}>
        <TvChip
          label="All"
          isSelected={topicKeys.length === 0}
          onSelect={() => setTopicKeys([])}
          selectsOnFocus={false}
          hasTVPreferredFocus={initiallyFocusedTopicKey === ALL_TOPICS_KEY}
        />
        {topicChoices.map((choice) => (
          <TvChip
            key={choice.key}
            label={choice.label}
            isSelected={topicKeys.includes(choice.key)}
            hasDot={choice.hasNewUploads}
            onSelect={() => toggleTopic(choice.key)}
            selectsOnFocus={false}
            hasTVPreferredFocus={initiallyFocusedTopicKey === choice.key}
          />
        ))}
      </ScrollView>

      <View style={styles.actions}>
        <TvButton label="Show channels" iconName="check" onPress={apply} />
        <TvButton label="Clear" iconName="close" onPress={clear} />
        <TvButton label="New topic" iconName="plus" onPress={onNewTopic} />
      </View>
    </TvDialog>
  );
}

const styles = StyleSheet.create({
  field: {
    alignSelf: 'stretch',
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
    fontWeight: '700',
    letterSpacing: 1,
  },
  /** Many topics scroll inside the dialog rather than push its buttons off the screen. */
  topics: {
    maxHeight: 244,
    flexGrow: 0,
  },
  /** Room around the chips for the focused chip's zoom. */
  topicsContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tvSpacing.small,
    padding: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: tvSpacing.medium,
  },
});
