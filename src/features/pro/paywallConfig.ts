/**
 * The paywall's settings, from the Firestore document config/paywall (see
 * firebase/functions/src/paywall/paywallConfig.ts, which reads the same document, and
 * firebase/firestore.rules). Changing them there reaches every app the next time it connects,
 * without a new build. Prices are set per currency on the Stripe price instead.
 */
export type PaywallConfig = {
  /** Off: everyone gets every feature. */
  paywallEnabled: boolean;
  /** Days of full access from a Google account's first sign-in. */
  trialDays: number;
  /** Active topics on Free; the others stay saved but locked. */
  freeTopicLimit: number;
  /** Used by the Firestore rules only; the apps offer no way to change the active topics. */
  activeTopicSwapDays: number;
  /** Editable lists on Free; the others stay readable. */
  freeListLimit: number;
  /** Lengths, in minutes, of Your selection allowed on Free. */
  freeSelectionBudgets: number[];
  /** How long a device trusts its last known Pro status without reaching the server. */
  offlineGraceDays: number;
  /**
   * Where Pro is sold, named in plain text by the Android, TV and iPhone apps, which may not
   * link to it, e.g. "app.vidbento.com".
   */
  purchaseSiteLabel: string;
};

export const DEFAULT_PAYWALL_CONFIG: PaywallConfig = {
  paywallEnabled: true,
  trialDays: 7,
  freeTopicLimit: 2,
  activeTopicSwapDays: 7,
  freeListLimit: 1,
  freeSelectionBudgets: [30],
  offlineGraceDays: 30,
  purchaseSiteLabel: 'app.vidbento.com',
};

/** The stored settings, with the defaults for anything missing or of the wrong type. */
export function readPaywallConfig(stored: unknown): PaywallConfig {
  const storedFields = isRecord(stored) ? stored : {};

  return {
    paywallEnabled: readBoolean(storedFields.paywallEnabled, DEFAULT_PAYWALL_CONFIG.paywallEnabled),
    trialDays: readCount(storedFields.trialDays, DEFAULT_PAYWALL_CONFIG.trialDays),
    freeTopicLimit: readCount(storedFields.freeTopicLimit, DEFAULT_PAYWALL_CONFIG.freeTopicLimit),
    activeTopicSwapDays: readCount(
      storedFields.activeTopicSwapDays,
      DEFAULT_PAYWALL_CONFIG.activeTopicSwapDays,
    ),
    freeListLimit: readCount(storedFields.freeListLimit, DEFAULT_PAYWALL_CONFIG.freeListLimit),
    freeSelectionBudgets: readBudgets(storedFields.freeSelectionBudgets),
    offlineGraceDays: readCount(
      storedFields.offlineGraceDays,
      DEFAULT_PAYWALL_CONFIG.offlineGraceDays,
    ),
    purchaseSiteLabel:
      typeof storedFields.purchaseSiteLabel === 'string' && storedFields.purchaseSiteLabel.trim()
        ? storedFields.purchaseSiteLabel.trim()
        : DEFAULT_PAYWALL_CONFIG.purchaseSiteLabel,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readBoolean(value: unknown, defaultValue: boolean): boolean {
  return typeof value === 'boolean' ? value : defaultValue;
}

function readCount(value: unknown, defaultValue: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : defaultValue;
}

function readBudgets(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return DEFAULT_PAYWALL_CONFIG.freeSelectionBudgets;
  }

  const budgets = value.filter(
    (budget): budget is number => typeof budget === 'number' && budget > 0,
  );
  return budgets.length > 0 ? budgets : DEFAULT_PAYWALL_CONFIG.freeSelectionBudgets;
}
