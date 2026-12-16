import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type ListStatusProps =
  | { status: 'loading' }
  | { status: 'failed'; errorMessage: string; onRetry: () => void }
  | {
      status: 'empty';
      message: string;
      /** The one thing to do next, e.g. "Create a topic". */
      action?: { label: string; onPress: () => void };
    };

/** Loading, error or empty state shown inside a list, under its header. */
export function ListStatus(props: ListStatusProps) {
  const { t } = useTranslation();
  switch (props.status) {
    case 'loading':
      return (
        <View style={styles.container}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      );
    case 'failed':
      return (
        <View style={styles.container}>
          <Text style={styles.errorMessage}>{props.errorMessage}</Text>
          <PrimaryButton label={t('common.tryAgain')} onPress={props.onRetry} />
        </View>
      );
    case 'empty':
      return props.action ? (
        <View style={styles.container}>
          <Text style={styles.emptyMessage}>{props.message}</Text>
          <PrimaryButton label={props.action.label} onPress={props.action.onPress} />
        </View>
      ) : (
        <Text style={styles.hint}>{props.message}</Text>
      );
  }
}

type LoadMoreFooterProps = {
  isLoadingMore: boolean;
  errorMessage: string | null;
};

/** Under a list that loads page by page: a spinner, or why the next page failed. */
export function LoadMoreFooter({ isLoadingMore, errorMessage }: LoadMoreFooterProps) {
  if (isLoadingMore) {
    return (
      <View style={styles.footer}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return errorMessage ? <Text style={styles.footerError}>{errorMessage}</Text> : null;
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.extraLarge,
  },
  errorMessage: {
    color: colors.danger,
    fontSize: 15,
    textAlign: 'center',
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 14,
    padding: spacing.large,
    textAlign: 'center',
  },
  footer: {
    paddingVertical: spacing.large,
  },
  footerError: {
    color: colors.warning,
    fontSize: 13,
    padding: spacing.large,
    textAlign: 'center',
  },
});
