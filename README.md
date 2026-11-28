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

Docs: [deploy checklist](docs/DEPLOY.md) · [RevenueCat / Bao Pro](docs/REVENUECAT.md) · [store listing (EN/SW)](docs/store-listing.md) · [privacy policy draft](docs/privacy-policy.md)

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

### Shared test server (shopcare.store)

Until the Firebase project is on the Blaze plan, this machine runs the backend with the
emulators, published through shopcare's nginx and the WireGuard ingress:

| Host | Service |
|---|---|
| `auth--bao.shopcare.store` | Auth emulator |
| `fs--bao.shopcare.store` | Firestore emulator |
| `fn--bao.shopcare.store` | Functions emulator |
| `app--bao.shopcare.store` | Web app |

```sh
scripts/remote-emulators.sh start     # emulators on 172.17.0.1 (data saved in .emulator-data/)
scripts/remote-emulators.sh web       # build + serve the web app for app--bao.shopcare.store
scripts/remote-emulators.sh proxy     # Bao's own nginx on 80/443 (infra/remote-emulators/docker-compose.yml)
```

The proxy uses the same ports as shopcare's nginx, so run one or the other. Alternatively,
`scripts/remote-emulators.sh install` adds `bao.conf` to shopcare's nginx so both share :443.
Ports and the certificate folder can be changed with `BAO_HTTP_PORT`, `BAO_HTTPS_PORT` and
`BAO_CERT_DIR`.
Apps built with `EXPO_PUBLIC_EMULATOR_HTTPS_DOMAIN=shopcare.store` use it (see `apps/mobile/.env.example`).
The proxy blocks the emulators' admin back doors, but emulators don't verify sign-in tokens:
fine for testing with friends, not for real players. Push notifications and the timeout
sweeper don't run in emulators (players' apps still claim timeouts).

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
  during play, and never for Bao Pro players.
- **RevenueCat**: **Bao Pro** (entitlement `bao_pro`: lifetime, yearly or monthly) removes
  ads and unlocks every board; coin packs are sold separately. Shown with RevenueCat's
  Paywall, managed with Customer Center. Full setup, including the Test Store for trying it
  without store accounts: [docs/REVENUECAT.md](docs/REVENUECAT.md).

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
