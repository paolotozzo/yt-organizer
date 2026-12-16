import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type ChannelTopicsBarProps = {
  topicNames: readonly string[];
  onEditTopics: () => void;
};

/**
 * Under a channel's details: which topics it is in, with a labelled button to change that,
 * where YouTube puts Subscribe. An icon in the top bar alone went unnoticed.
 */
export function ChannelTopicsBar({ topicNames, onEditTopics }: ChannelTopicsBarProps) {
  const { t } = useTranslation();
  const hasTopics = topicNames.length > 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        hasTopics
          ? t('channels.topicsBar.inTopicsLabel', { topics: topicNames.join(', ') })
          : t('channels.topicsBar.noTopicLabel')
      }
      onPress={onEditTopics}
      style={styles.bar}
    >
      <MaterialCommunityIcons
        name={hasTopics ? 'folder-outline' : 'folder-alert-outline'}
        size={20}
        color={colors.textSecondary}
      />
      <View style={styles.texts}>
        <Text style={styles.label}>{t('navigation.topics')}</Text>
        <Text style={styles.topics} numberOfLines={2}>
          {hasTopics ? topicNames.join(', ') : t('channels.topicsBar.noTopic')}
        </Text>
      </View>
      <PrimaryButton
        label={hasTopics ? t('channels.topicsBar.change') : t('channels.topicsBar.addToTopic')}
        variant={hasTopics ? 'outlined' : 'filled'}
        onPress={onEditTopics}
        style={styles.button}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    marginHorizontal: spacing.medium,
    marginBottom: spacing.medium,
    paddingVertical: spacing.small,
    paddingLeft: spacing.medium,
    paddingRight: spacing.small,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  topics: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  button: {
    minHeight: 40,
    paddingHorizontal: spacing.medium,
  },
});
