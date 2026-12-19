import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { colors, spacing } from '@/theme/colors';

import { CheckoutError, confirmCheckout, startCheckout } from '../checkoutApi';
import { useWideProLayout } from '../useWideProLayout';

type PurchaseState =
  | { kind: 'idle' }
  | { kind: 'opening' }
  | { kind: 'confirming' }
  | { kind: 'purchased' }
  | { kind: 'pending' }
  | { kind: 'failed'; message: string };

/**
 * The web app sells Pro: the button opens Stripe Checkout, and Stripe sends the person back here
 * with `?checkout=<session id>`, which the server confirms. The account's entitlement updates
 * every signed-in device by itself.
 */
export function ProPurchaseSection() {
  const { t } = useTranslation();
  const isWide = useWideProLayout();
  const { checkout: returnedSessionId } = useLocalSearchParams<{ checkout?: string }>();
  const [state, setState] = useState<PurchaseState>(
    returnedSessionId ? { kind: 'confirming' } : { kind: 'idle' },
  );

  useEffect(() => {
    if (!returnedSessionId) {
      return;
    }

    let isCurrent = true;
    // The session id stays out of the address, so a reload or a shared link doesn't reuse it.
    router.setParams({ checkout: undefined });

    confirmCheckout(returnedSessionId)
      .then((isPro) => isCurrent && setState({ kind: isPro ? 'purchased' : 'pending' }))
      .catch((error: unknown) => {
        console.warn('Could not confirm the checkout', error);
        // The webhook grants Pro anyway; the entitlement then updates this screen.
        if (isCurrent) {
          setState({ kind: 'pending' });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [returnedSessionId]);

  async function buy() {
    setState({ kind: 'opening' });

    try {
      window.location.assign(await startCheckout());
    } catch (error) {
      console.warn('Could not start the checkout', error);
      const isNotForSale = error instanceof CheckoutError && error.code === 'not_for_sale';
      setState({ kind: 'failed', message: isNotForSale ? t('pro.notForSale') : t('pro.buyFailed') });
    }
  }

  if (state.kind === 'purchased') {
    return <Text style={styles.success}>{t('pro.purchased')}</Text>;
  }

  return (
    <View style={styles.section}>
      {state.kind === 'confirming' ? <Text style={styles.text}>{t('pro.confirming')}</Text> : null}
      {state.kind === 'pending' ? <Text style={styles.text}>{t('pro.paymentPending')}</Text> : null}
      {state.kind === 'failed' ? <Text style={styles.problem}>{state.message}</Text> : null}
      <Text style={isWide ? styles.offer : styles.text}>
        {isWide ? t('pro.lifetimeOffer') : t('pro.oneTime')}
      </Text>
      <PrimaryButton
        label={state.kind === 'opening' ? t('pro.buying') : t('pro.buy')}
        isLoading={state.kind === 'opening' || state.kind === 'confirming'}
        onPress={buy}
        style={isWide ? styles.wideButton : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.medium,
  },
  text: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 21,
  },
  offer: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 21,
  },
  // As wide as its label needs, instead of the whole column.
  wideButton: {
    alignSelf: 'flex-start',
  },
  success: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  problem: {
    color: colors.danger,
    fontSize: 15,
  },
});
