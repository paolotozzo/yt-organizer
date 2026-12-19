import { getFirestore } from 'firebase-admin/firestore';

/**
 * The paywall's settings, kept in the Firestore document config/paywall so they change without
 * a new build or deploy. The apps read the same document (src/features/pro in the app) and the
 * Firestore rules read it too, so the server, the rules and the apps never disagree. Anyone may
 * read it; only the Firebase console (or the Admin SDK) can change it.
 *
 * Prices are not here: each currency's amount is set on the Stripe price named by
 * `stripePriceId` (Stripe Dashboard > Product catalog > VidBento Pro > the price's currencies).
 */
export type PaywallConfig = {
  /** Off: everyone gets every feature, and the Pro screen says so. */
  paywallEnabled: boolean;
  /** Days of full access from a Google account's first sign-in. Applies to running trials too. */
  trialDays: number;
  /** Active topics on Free; the others stay saved but locked. */
  freeTopicLimit: number;
  /** Free accounts may change their active topics once per this many days. */
  activeTopicSwapDays: number;
  /** Editable lists on Free; the others stay readable. */
  freeListLimit: number;
  /** Lengths, in minutes, of Your selection allowed on Free. */
  freeSelectionBudgets: number[];
  /** How long a device trusts its last known Pro status without reaching the server. */
  offlineGraceDays: number;
  /** The Stripe price the Buy button sells, e.g. price_123. Switch it to run a sale price. */
  stripePriceId: string;
  /** Sell through Stripe Managed Payments (Stripe is the merchant of record and files the tax). */
  stripeManagedPayments: boolean;
};

export const PAYWALL_CONFIG_PATH = 'config/paywall';

export const DEFAULT_PAYWALL_CONFIG: PaywallConfig = {
  paywallEnabled: true,
  trialDays: 7,
  freeTopicLimit: 2,
  activeTopicSwapDays: 7,
  freeListLimit: 1,
  freeSelectionBudgets: [30],
  offlineGraceDays: 30,
  stripePriceId: '',
  stripeManagedPayments: true,
};

/** A function instance serves many requests; the settings are read at most once a minute. */
const CONFIG_CACHE_MS = 60 * 1000;

let cachedConfig: { config: PaywallConfig; readAt: number } | null = null;

export async function readPaywallConfig(): Promise<PaywallConfig> {
  if (cachedConfig && Date.now() - cachedConfig.readAt < CONFIG_CACHE_MS) {
    return cachedConfig.config;
  }

  const snapshot = await getFirestore().doc(PAYWALL_CONFIG_PATH).get();
  const config = withDefaults(snapshot.data());
  cachedConfig = { config, readAt: Date.now() };
  return config;
}

/** Fills in what the stored document leaves out or holds with the wrong type. */
function withDefaults(stored: Record<string, unknown> | undefined): PaywallConfig {
  const config: Record<string, unknown> = { ...DEFAULT_PAYWALL_CONFIG };

  for (const [key, defaultValue] of Object.entries(DEFAULT_PAYWALL_CONFIG)) {
    const value = stored?.[key];

    if (Array.isArray(defaultValue) ? Array.isArray(value) : typeof value === typeof defaultValue) {
      config[key] = value;
    }
  }

  return config as PaywallConfig;
}
