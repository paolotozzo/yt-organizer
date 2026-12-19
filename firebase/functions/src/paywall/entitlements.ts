import { FieldValue, getFirestore, Timestamp, type DocumentReference } from 'firebase-admin/firestore';

/**
 * What each account may use, at entitlements/{Firebase uid}: when its trial started and whether
 * it bought Pro. It lives outside users/{uid} on purpose: Delete my data, a revoked Google
 * access and the inactivity cleanup erase users/{uid}, and none of them may take away a purchase
 * or hand out a second trial.
 *
 * The apps can read their own document and can only create it with `trialStartedAt` set to the
 * server's time (see firestore.rules); everything about Pro is written here, by the server.
 */
export const ENTITLEMENTS_COLLECTION = 'entitlements';

/** Where a purchase came from. Apple and Google Play purchases will write the same fields. */
export type ProSource = 'stripe' | 'gift';

export type StripePurchase = {
  checkoutSessionId: string;
  paymentIntentId: string | null;
  customerId: string | null;
  amountTotal: number | null;
  currency: string | null;
  livemode: boolean;
};

function entitlementOf(firebaseUserId: string): DocumentReference {
  return getFirestore().collection(ENTITLEMENTS_COLLECTION).doc(firebaseUserId);
}

/** Starts the account's trial at its first sign-in; later sign-ins leave it as it was. */
export async function startTrialIfNew(firebaseUserId: string): Promise<void> {
  try {
    await entitlementOf(firebaseUserId).create({ trialStartedAt: FieldValue.serverTimestamp() });
  } catch (error) {
    if (!isAlreadyExistsError(error)) {
      throw error;
    }
  }
}

function isAlreadyExistsError(error: unknown): boolean {
  // gRPC status 6, ALREADY_EXISTS.
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 6;
}

export async function hasPro(firebaseUserId: string): Promise<boolean> {
  const snapshot = await entitlementOf(firebaseUserId).get();
  return snapshot.get('isPro') === true;
}

/** Records a paid Stripe checkout. Stripe may send the same event twice; that is harmless. */
export async function grantProFromStripe(
  firebaseUserId: string,
  purchase: StripePurchase,
): Promise<void> {
  await entitlementOf(firebaseUserId).set(
    {
      isPro: true,
      proSource: 'stripe' satisfies ProSource,
      proGrantedAt: FieldValue.serverTimestamp(),
      proRevokedAt: FieldValue.delete(),
      proRevokedReason: FieldValue.delete(),
      stripe: purchase,
    },
    { merge: true },
  );
}

export type RevocationReason = 'refunded' | 'dispute_lost';

/**
 * Takes Pro away from whoever bought it with this payment, after a full refund or a lost
 * dispute. The account keeps its trial date, so it drops to Free, and keeps all its data.
 */
export async function revokeProOfPayment(
  paymentIntentId: string,
  reason: RevocationReason,
): Promise<number> {
  const purchases = await getFirestore()
    .collection(ENTITLEMENTS_COLLECTION)
    .where('stripe.paymentIntentId', '==', paymentIntentId)
    .get();

  await Promise.all(
    purchases.docs.map((purchase) =>
      purchase.ref.update({
        isPro: false,
        proRevokedAt: Timestamp.now(),
        proRevokedReason: reason,
      }),
    ),
  );
  return purchases.size;
}
