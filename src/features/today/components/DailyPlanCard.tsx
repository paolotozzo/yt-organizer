import { StyleSheet, Text, View } from 'react-native';

import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { colors, spacing } from '@/theme/colors';

import type { DailyPlan } from '../dailyPlan';
import { formatMinutes } from '@/features/videos/videoFormatting';

import { joinNames } from '../planFormatting';

import { BudgetPicker } from './BudgetPicker';
import { useTranslation } from 'react-i18next';

type DailyPlanCardProps = {
  plan: DailyPlan;
  /** The topics of the planned videos, in display order. */
  topicNames: readonly string[];
  budgetChoicesMinutes: readonly number[];
  budgetMinutes: number;
  onSelectBudget: (minutes: number) => void;
};

/** The plan's total time, its topics, how much was already watched, and the budget choice. */
export function DailyPlanCard({
  plan,
  topicNames,
  budgetChoicesMinutes,
  budgetMinutes,
  onSelectBudget,
}: DailyPlanCardProps) {
  const { t } = useTranslation();
  const { isDesktop } = useDesktopLayout();
  const estimatePrefix = plan.hasEstimatedDurations ? '~' : '';
  const plannedLabel = `${estimatePrefix}${formatMinutes(plan.plannedSeconds)}`;
  const watchedFraction = plan.plannedSeconds > 0 ? plan.watchedSeconds / plan.plannedSeconds : 0;
  const videoSummary = [t('common.videoCount', { count: plan.items.length }), joinNames(topicNames)]
    .filter(Boolean)
    .join(' · ');

  const budgetPicker = (
    <BudgetPicker
      choicesMinutes={budgetChoicesMinutes}
      selectedMinutes={budgetMinutes}
      onSelect={onSelectBudget}
    />
  );

  return (
    <View style={[styles.card, isDesktop && styles.desktopCard]}>
      <Text style={styles.caption}>{t('today.yourPlan')}</Text>
      <Text style={styles.total}>{plannedLabel}</Text>
      <Text style={styles.summary} numberOfLines={2}>
        {videoSummary}
      </Text>

      <View
        style={styles.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(watchedFraction * 100) }}
      >
        <View style={[styles.fill, { width: `${Math.min(1, watchedFraction) * 100}%` }]} />
      </View>
      <Text style={styles.progressText}>
        {t('today.watchedOfPlanned', {
          watched: formatMinutes(plan.watchedSeconds),
          planned: plannedLabel,
        })}
      </Text>

      {isDesktop ? (
        // The dropdown names itself, so it needs no caption above it.
        <View style={styles.budget}>{budgetPicker}</View>
      ) : (
        <View style={styles.budget}>
          <Text style={styles.caption}>{t('today.timeForToday')}</Text>
          {budgetPicker}
        </View>
      )}

      {plan.hasEstimatedDurations ? (
        <Text style={styles.note}>
          {t('today.estimateNote')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.extraSmall,
    marginHorizontal: spacing.medium,
    padding: spacing.medium,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  // Beside the selection in the desktop layout, which sets its width and margins.
  desktopCard: {
    marginHorizontal: 0,
    padding: spacing.large,
  },
  caption: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  total: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: '800',
  },
  summary: {
    color: colors.textPrimary,
    fontSize: 15,
  },
  track: {
    height: 6,
    marginTop: spacing.medium,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.surfaceBorder,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  progressText: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: spacing.extraSmall,
  },
  budget: {
    gap: spacing.small,
    marginTop: spacing.medium,
  },
  note: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: spacing.small,
  },
});
