# VidBento Pro: the paywall

A one-time purchase, sold only in the web app through Stripe Checkout (Stripe Managed Payments,
so Stripe is the merchant of record and handles VAT and sales tax). Every app reads the same
entitlement, so a purchase on the web unlocks the phone and TV apps of the same Google account.

## Plans

- **Trial**: every feature for `trialDays` from the account's first sign-in on any device.
- **Free**: `freeTopicLimit` active topics (the first ones in the account's order when the
  trial ends; the others stay saved but locked, and the apps offer no way to swap them), `freeListLimit` editable lists (the others are
  read-only), Your selection only in `freeSelectionBudgets`, no New selection, no saving to
  YouTube playlists, no sync, no TV app. Watching videos is free in every plan (YouTube API
  policy III.F.3.a). Nothing is ever deleted when an account drops to Free.
- **Pro**: everything, for good.

## Changing settings without a new build

Everything below reaches every app the next time it connects.

| What | Where |
| --- | --- |
| Price in each currency | Stripe Dashboard > Product catalog > VidBento Pro > the price > currency options. Currencies not listed are converted from USD by Stripe's Adaptive Pricing. |
| Sale or launch price | Create a second price on the product, then put its id in `stripePriceId` below. Put the old id back to end the sale. |
| Trial length, Free limits, offline grace | Firebase console > Firestore > `config/paywall` |
| Paywall off (everyone gets everything) | `config/paywall` > `paywallEnabled: false` |

Fields of `config/paywall` (a missing field uses the default; see
`functions/src/paywall/paywallConfig.ts` and `src/features/pro/paywallConfig.ts`):

| Field | Default | Meaning |
| --- | --- | --- |
| `paywallEnabled` | `true` | Off: every feature for everyone |
| `trialDays` | `7` | Trial length; applies to running trials too |
| `freeTopicLimit` | `2` | Active topics on Free |
| `activeTopicSwapDays` | `7` | Days between changes of the active topics that the rules accept on Free; the apps no longer offer it |
| `freeListLimit` | `1` | Editable lists on Free |
| `freeSelectionBudgets` | `[30]` | Your selection lengths (minutes) on Free |
| `offlineGraceDays` | `30` | How long a device trusts its last known Pro status offline |
| `stripePriceId` | (none) | The Stripe price the Buy button sells; empty means not for sale |
| `stripeManagedPayments` | `true` | Sell through Managed Payments |
| `purchaseSiteLabel` | `app.vidbento.com` | Where Android, TV and iPhone say Pro is sold (plain text, no link) |

Whole numbers only for the counts and days.

## How it is enforced

- `entitlements/{uid}`: `trialStartedAt` (written at first sign-in by the `signIn` function, or
  once by an app signed in before the paywall existed, with the server's time) and `isPro`
  (written only by the `checkout` and `stripeWebhook` functions). Kept outside `users/{uid}`, so
  Delete my data, revoked access and the inactivity cleanup never remove a purchase or restart a
  trial.
- `firestore.rules`: the synced library (`users/{uid}/library`) needs Pro, a running trial or
  the paywall off; the apps can't write `isPro`; `activeTopics/{uid}` changes at most once per
  `activeTopicSwapDays` on Free.
- The apps apply the Free limits on the device. A modified app could lift those, but never sync,
  the TV's data from the phone, or a purchase.
- Stripe webhook (`https://api.vidbento.com/stripe-webhook`): `checkout.session.completed` and
  `checkout.session.async_payment_succeeded` grant Pro; `charge.refunded` (full refund) and
  `charge.dispute.closed` (lost) remove it.

To grant Pro by hand (a gift, a tester), set `isPro: true` and `proSource: "gift"` on the
account's `entitlements/{uid}` document in the Firebase console.

## Secrets

`firebase functions:secrets:set STRIPE_SECRET_KEY` (a restricted key with write access to
Checkout Sessions and read access to Charges is enough) and
`firebase functions:secrets:set STRIPE_WEBHOOK_SECRET` (the `whsec_...` signing secret of the
webhook endpoint), then deploy the functions.

## Testing the rules

`cd rules-test && npm install && npm test` runs `firestoreRules.test.mjs` against the Firestore
emulator (needs Java 25 or later).
