import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { TvButton } from '@/components/tv/TvButton';
import { TvDialog } from '@/components/tv/TvDialog';
import { TvFocusGuide } from '@/components/tv/TvFocusGuide';
import { TvCheckRow } from '@/components/tv/TvListRow';
import { TvTextField } from '@/components/tv/TvTextField';
import { describeChannelCount } from '@/features/folders/folderViews';
import {
  NO_CHANNEL_BROWSER_FILTER,
  UNASSIGNED_TOPIC_KEY,
  type ChannelBrowserFilter,
} from '@/features/inbox/channelBrowser/channelBrowserFilter';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useTranslation } from 'react-i18next';

/** The "All channels" row, which clears the chosen topics. */
const ALL_TOPICS_KEY = 'all';

export type TvTopicChoice = {
  /** A folder id, or UNASSIGNED_TOPIC_KEY. */
  key: string;
  label: string;
  channelCount: number;
  /** Some of its channels have new uploads. */
  hasNewUploads: boolean;
};

type TvChannelSearchDialogProps = {
  topicChoices: readonly TvTopicChoice[];
  /** Every subscribed channel, the count beside All channels. */
  allChannelCount: number;
  /** What the list shows now: the dialog opens with it, to change. */
  appliedFilter: ChannelBrowserFilter;
  /** The dialog is done: list what was picked and close it. */
  onApply: (filter: ChannelBrowserFilter) => void;
};

/**
 * Picks what the channel browser lists: keywords, and any number of topics (none means all).
 * Two columns, each its own focus area: the keywords field and the buttons on the left, the
 * topics as one checklist on the right, so Up and Down always move one row and Left and Right
 * switch columns. Search, the keyboard's own search key and Back all apply what is picked and
 * close the dialog, so leaving it never loses a choice. Mounted only while open, so each opening
 * starts from the list's filter.
 */
export function TvChannelSearchDialog({
  topicChoices,
  allChannelCount,
  appliedFilter,
  onApply,
}: TvChannelSearchDialogProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(appliedFilter.query);
  const [topicKeys, setTopicKeys] = useState<readonly string[]>(appliedFilter.topicKeys);
  // The dialog opens on the topics, not on the keywords field: a field focused as a window opens
  // brings up the TV's keyboard on its own. The field is one press left, and OK opens the keyboard.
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
    <TvDialog isVisible isWide title={t('inbox.findChannels')} onClose={apply}>
      <View style={styles.columns}>
        <TvFocusGuide autoFocus style={styles.keywordsColumn}>
          <TvTextField
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={apply}
            placeholder={t('inbox.channelName')}
            accessibilityLabel={t('inbox.channelName')}
            iconName="magnify"
            style={styles.stretched}
          />
          <View style={styles.buttonRow}>
            <TvButton label={t('common.search')} iconName="magnify" onPress={apply} style={styles.button} />
            <TvButton label={t('common.clear')} iconName="close" onPress={clear} style={styles.button} />
          </View>
        </TvFocusGuide>

        <TvFocusGuide autoFocus style={styles.topicsColumn}>
          <Text style={styles.sectionLabel}>{t('inbox.topicsHeading')}</Text>
          <ScrollView style={styles.topics} contentContainerStyle={styles.topicsContent}>
            <TvCheckRow
              label={t('inbox.allChannels')}
              isChecked={topicKeys.length === 0}
              detail={describeChannelCount(allChannelCount)}
              onPress={() => setTopicKeys([])}
              hasTVPreferredFocus={initiallyFocusedTopicKey === ALL_TOPICS_KEY}
            />
            {topicChoices.map((choice) => (
              <View key={choice.key}>
                {choice.key === UNASSIGNED_TOPIC_KEY ? <View style={styles.divider} /> : null}
                <TvCheckRow
                  label={choice.label}
                  isChecked={topicKeys.includes(choice.key)}
                  detail={describeChannelCount(choice.channelCount)}
                  hasDot={choice.hasNewUploads}
                  onPress={() => toggleTopic(choice.key)}
                  hasTVPreferredFocus={initiallyFocusedTopicKey === choice.key}
                />
              </View>
            ))}
          </ScrollView>
        </TvFocusGuide>
      </View>
    </TvDialog>
  );
}

const styles = StyleSheet.create({
  columns: {
    flexDirection: 'row',
    gap: tvSpacing.large,
  },
  keywordsColumn: {
    width: 240,
    gap: tvSpacing.medium,
  },
  stretched: {
    alignSelf: 'stretch',
  },
  /** Side by side under the search field, starting at its left edge. */
  buttonRow: {
    flexDirection: 'row',
    gap: tvSpacing.small,
  },
  /**
   * With the search field's border width, so the field's icon and Search's line up. The faint
   * outline keeps them looking like buttons while unfocused, when their fill matches the dialog.
   */
  button: {
    borderWidth: tvFocus.borderWidth,
    borderColor: colors.surfaceBorder,
  },
  topicsColumn: {
    flex: 1,
    gap: tvSpacing.small,
  },
  sectionLabel: {
    paddingHorizontal: tvSpacing.medium,
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
    fontWeight: '700',
    letterSpacing: 1,
  },
  /** Many topics scroll inside their column, while the buttons stay put on the left. */
  topics: {
    maxHeight: 300,
    flexGrow: 0,
  },
  topicsContent: {
    gap: tvSpacing.small / 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: tvSpacing.small,
    backgroundColor: colors.surfaceBorder,
  },
});
