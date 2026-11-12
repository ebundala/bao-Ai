# Bao

Cross-platform mancala games — Bao (la Kujifunza, la Kiswahili), Kalah and Oware — with
local play vs AI, pass-and-play, and online play with friends (Firebase).

## Layout

| Path | What |
|---|---|
| `packages/engine` | Pure TypeScript rules engine shared by app, server and AI |
| `packages/ai` | Bots: easy (random), medium (greedy), hard (alpha-beta) |
| `apps/mobile` | Expo app for iOS / Android / web |
| `functions` | Firebase Cloud Functions: server-checked moves, matchmaking, timeouts |
| `firebase` | Firestore security rules and indexes |
| `legacy/cocos` | Original 2017 Cocos Creator prototype, kept for reference |

Docs: [deploy checklist](docs/DEPLOY.md) · [store listing (EN/SW)](docs/store-listing.md) · [privacy policy draft](docs/privacy-policy.md)

## Development

```sh
pnpm install
pnpm test        # all package tests
pnpm typecheck
```

## Online play in development

Online play runs against the Firebase emulators under the offline `demo-bao`
project, so no Firebase account is needed (Java is required by the emulators).

```sh
# terminal 1: build functions and start emulators
pnpm --dir functions build
npx --prefix functions firebase emulators:start --config firebase.json --only auth,firestore,functions --project demo-bao

# terminal 2: start the app (web, or Expo Go on a phone)
cd apps/mobile && npx expo start
```

On a physical phone set `EXPO_PUBLIC_EMULATOR_HOST` to your computer's LAN IP
(see `apps/mobile/.env.example`). For production, fill in the
`EXPO_PUBLIC_FIREBASE_*` values from your Firebase project.

Emulator integration tests: `pnpm --dir functions test:emulator`.

### Push notifications

"Your turn" notifications go through Expo's push service. They need an EAS
project (`npx eas-cli@latest init` in `apps/mobile`, which sets the project ID)
and a development or store build: Expo Go on Android has no remote push.
Until then the app skips push registration silently. The emulators never send
real pushes.

### Ads and in-app purchases

Both need a development or store build (`eas build --profile development`):
Expo Go and the web skip them. Without configuration the app shows Google's
**test** ads and keeps purchases switched off.

- **AdMob**: replace the sample app IDs in `apps/mobile/app.json` and set the
  `EXPO_PUBLIC_ADMOB_*` ad unit IDs. Consent (EEA/UK) is requested before ads load.
  Interstitials appear at most every 3rd finished game, 3+ minutes apart, never
  during play, and never after "Remove ads".
- **RevenueCat**: create products `remove_ads` (unlocks entitlement `no_ads`),
  `coins_500` and `coins_1500` in Play Console / App Store Connect and in a
  RevenueCat offering, then set the `EXPO_PUBLIC_REVENUECAT_*` keys.
  Coin packs are credited by the server: point a RevenueCat webhook at the
  `revenuecatWebhook` function and store its Authorization header value with
  `firebase functions:secrets:set REVENUECAT_WEBHOOK_AUTH`.

### Languages

The app follows the phone's language (English or Kiswahili) and can be switched in
Profile → Settings. Strings live in `apps/mobile/src/i18n/en.ts` and `sw.ts`; the
Swahili file is type-checked against the English keys, so a missing translation is a
compile error. The Swahili is a draft awaiting native-speaker review.

### Web hosting

`firebase.json` serves the web build from `apps/mobile/dist` and rewrites every
path to the app, so shared invite links (`https://<site>/join/CODE`) open the
join screen. Set `EXPO_PUBLIC_WEB_URL` so phones put that https link in invites.

## Engine API

```ts
import { getVariant } from '@bao/engine';

const v = getVariant('kalah');
let s = v.initialState();
const [move] = v.legalMoves(s);
const { state, events } = v.applyMove(s, move!); // events drive UI animation
```

States and moves are plain JSON, so the same code validates moves on the server.
