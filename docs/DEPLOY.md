# Deploy checklist

Everything runs locally against the Firebase emulators with no accounts (see the
README). This is the path to a public release. Do the steps in order; each one
says what it unlocks.

## 1. Firebase (online play, friends, ratings)

1. Create a Firebase project. Upgrade it to the **Blaze** plan (Cloud Functions and the scheduled timeout sweeper need it).
2. Enable **Authentication → Anonymous**. Create a **Firestore** database (choose a region near your players, e.g. `europe-west1`; functions use `europe-west1`, change `REGION` in `functions/src/index.ts` to move them).
3. `npx --prefix functions firebase login`, then put the project ID in `.firebaserc` (replace `demo-bao`).
4. Deploy rules, indexes and functions:
   ```sh
   npx --prefix functions firebase deploy --only firestore,functions
   ```
5. Add a **Web app** in the Firebase console and copy its config into the app env (`apps/mobile/.env` or EAS env):
   `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`.
   (The Firebase web config is public by design; security comes from `firebase/firestore.rules`.)

## 2. EAS (builds, updates, push)

1. Change the app identifiers if needed: `ios.bundleIdentifier` and `android.package` in `apps/mobile/app.json` (currently `com.ebundala.bao`). **They can't change after release.**
2. `cd apps/mobile && npx eas-cli@latest init`, then set `EAS_PROJECT_ID` in EAS env (enables EAS Update and push).
3. Push notifications:
   - Android: add FCM V1 credentials (`eas credentials`, see https://docs.expo.dev/push-notifications/fcm-credentials/).
   - iOS: let EAS create the APNs key when it asks during `eas build`.
4. Development build to test ads, purchases and push on a phone:
   ```sh
   eas build --profile development --platform android
   ```

## 3. Web (invite links)

```sh
npx --prefix functions firebase deploy --only hosting
```
Set `EXPO_PUBLIC_WEB_URL` to the hosting URL so invites sent from phones include an https link.

## 4. Monetization (optional for the first release)

**AdMob**
1. Create Android and iOS apps in AdMob. Replace the sample app IDs in `apps/mobile/app.json` (`react-native-google-mobile-ads` plugin).
2. Create a rewarded and an interstitial unit per platform; set `EXPO_PUBLIC_ADMOB_*`.
3. Set up the consent message (Privacy & messaging → GDPR) in AdMob.

**RevenueCat**
1. In Play Console and App Store Connect create: `remove_ads` (non-consumable), `coins_500` and `coins_1500` (consumables).
2. In RevenueCat: add the apps, an entitlement `no_ads` attached to `remove_ads`, and a current offering containing all three products.
3. Set `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` / `_IOS_KEY` (public SDK keys).
4. Webhook (needs RevenueCat Pro): URL = the `revenuecatWebhook` function URL; choose an Authorization header value, then
   ```sh
   npx --prefix functions firebase functions:secrets:set REVENUECAT_WEBHOOK_AUTH
   ```
   and redeploy functions.
5. Make a sandbox coin-pack purchase and confirm the coins arrive (this confirms the event type is `NON_RENEWING_PURCHASE`).

## 5. Monitoring

- **Sentry:** create a React Native project; set `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` in EAS env, and `SENTRY_AUTH_TOKEN` as a sensitive EAS secret for every environment you build (`development`, `preview`, `production`).
- **PostHog (optional):** create an EU project and set `EXPO_PUBLIC_POSTHOG_KEY`. Players stay opted out until they switch on stats in Settings.

## 6. Before submitting

- [ ] Native Kiswahili speaker reviewed `apps/mobile/src/i18n/sw.ts` and `docs/store-listing.md`
- [ ] Bao rules confirmed by an experienced player (see open rule questions in the README / commit history)
- [ ] Privacy policy (`docs/privacy-policy.md`) completed, reviewed and published at a public URL
- [ ] Real AdMob IDs in place (or ads intentionally left on test IDs = no revenue)
- [ ] Production build tested on a real Android phone and iPhone: local game, online match, invite link, rematch, push, purchase, restore
- [ ] Store listing, screenshots and data-safety form filled in from `docs/store-listing.md`
- [ ] CI green on `master`

## 7. Release

```sh
cd apps/mobile
eas build --profile production --platform all
eas submit --profile production --platform all
```
After release, ship JS-only fixes with `eas update --channel production`. Anything that
changes native modules or `app.json` needs a new build (bump `version`).
