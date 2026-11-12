# RevenueCat setup: Bao Pro and coin packs

What the app sells:

| What | Product id | Type | Where it's granted |
|---|---|---|---|
| Bao Pro, lifetime | `lifetime` | Non-consumable (one-time) | Entitlement `bao_pro` |
| Bao Pro, yearly | `yearly` | Auto-renewing subscription | Entitlement `bao_pro` |
| Bao Pro, monthly | `monthly` | Auto-renewing subscription | Entitlement `bao_pro` |
| 500 coins | `coins_500` | Consumable | Server webhook adds coins |
| 1500 coins | `coins_1500` | Consumable | Server webhook adds coins |

**Bao Pro** = no ads between games, and every board unlocked. Rewarded ads
("Watch an ad, +25 coins") stay available because players choose them.

## How it fits together

```
App ── RevenueCat SDK (appUserID = Firebase uid) ── App Store / Google Play
 │                         │
 │  paywall, restore,      │  webhook (coin packs)
 │  Customer Center        ▼
 └── refreshPro ──► Cloud Function ── RevenueCat REST API (secret key)
                         │
                         └─► wallets/{uid}.proUntil  (server-verified Pro)
```

- The app shows Pro instantly from RevenueCat's customer info (with a live listener).
- The **server** stores `proUntil` only after checking RevenueCat itself (`refreshPro`),
  because Pro unlocks boards and the server enforces board ownership. The app's claim is
  never trusted. Pro also follows the account to the web and other devices.
- When Pro lapses, a board that came with Pro falls back to Classic. Boards bought
  with coins stay.

Code: `apps/mobile/src/monetize/` (SDK, paywall, Customer Center) and
`functions/src/index.ts` (`refreshPro`, `revenuecatWebhook`).

## 1. Try it now with the Test Store (no store setup)

1. RevenueCat dashboard → your project → **Apps and providers → Test configuration** →
   create a Test Store. You get a key starting `test_`.
2. Put it in `apps/mobile/.env` (gitignored):
   ```
   EXPO_PUBLIC_REVENUECAT_TEST_KEY=test_…
   ```
3. Create the products and offerings below as Test Store products.
4. Run a development build (`eas build --profile development`, or `npx expo run:android`).
   Purchases show a test modal with success / failure / cancel. Test subscriptions renew
   quickly (monthly every 5 minutes, up to 5 times).

> **Never ship the Test Store key.** RevenueCat deliberately crashes release builds that use
> it, including TestFlight and Play test tracks. The app only uses it when `__DEV__` is true,
> and refuses to configure a release build with a `test_` key.

## 2. Dashboard configuration

**Entitlement**
- Product catalog → Entitlements → **New**: identifier `bao_pro`, description "Bao Pro".

**Products** (create in each store first, then import into RevenueCat)
- Google Play Console: `lifetime` as an in-app product; `yearly` and `monthly` as
  subscriptions (one base plan each); `coins_500`, `coins_1500` as in-app products.
- App Store Connect: `lifetime` non-consumable; `yearly` and `monthly` auto-renewable
  subscriptions in one subscription group; `coins_500`, `coins_1500` consumables.
- RevenueCat → Product catalog → Products: import them; attach `lifetime`, `yearly`
  and `monthly` to the `bao_pro` entitlement. Do **not** attach the coin packs.

**Offerings**
- `default` (mark as **Current**): packages `$rc_lifetime` → lifetime, `$rc_annual` →
  yearly, `$rc_monthly` → monthly. This is what the paywall shows.
- `coins`: packages for `coins_500` and `coins_1500` (custom package ids are fine). The
  shop's "Get coins" section reads this offering by its identifier.

**Paywall**
- Offerings → `default` → **Paywall** → pick a template, edit copy in English and
  Kiswahili (Localization), save. The app shows it with `RevenueCatUI.presentPaywall()`
  from the shop's **Go Pro** button. No app update is needed to change it.

**Customer Center** (requires a RevenueCat Pro or Enterprise plan)
- Tools → Customer Center: configure management options and the cancellation survey.
  Pro players see **Manage subscription** in the shop, which opens it with
  `RevenueCatUI.presentCustomerCenter()`. Without the plan, use the store's own
  subscription settings.

## 3. Keys

| Key | Where | Secret? |
|---|---|---|
| Test Store key `test_…` | `apps/mobile/.env` (dev only) | No, but never ship |
| Google public SDK key `goog_…` | `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (EAS env) | No (public) |
| Apple public SDK key `appl_…` | `EXPO_PUBLIC_REVENUECAT_IOS_KEY` (EAS env) | No (public) |
| Secret API key `sk_…` | `firebase functions:secrets:set REVENUECAT_SECRET_API_KEY` | **Yes**: server only |
| Webhook Authorization value | `firebase functions:secrets:set REVENUECAT_WEBHOOK_AUTH` | **Yes**: server only |

Then redeploy functions: `npx --prefix functions firebase deploy --only functions`.

## 4. Webhook (coin packs)

Integrations → Webhooks → add the `revenuecatWebhook` function URL with the same
Authorization value you stored above. Needs RevenueCat's Pro plan. Coin purchases are
credited once per event id (retries are safe) and refunds take the coins back.

## 5. Checklist before release

- [ ] Sandbox purchase of each Pro product on Android and iOS: Pro turns on, ads stop, all boards usable
- [ ] Monthly sandbox subscription expires: Pro turns off, a Pro-only board falls back to Classic
- [ ] Restore on a second device signed in to the same store account
- [ ] Coin pack purchase: coins arrive once (check the event type is `NON_RENEWING_PURCHASE`)
- [ ] Release build uses `goog_` / `appl_` keys, never `test_`
