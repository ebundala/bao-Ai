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

## Engine API

```ts
import { getVariant } from '@bao/engine';

const v = getVariant('kalah');
let s = v.initialState();
const [move] = v.legalMoves(s);
const { state, events } = v.applyMove(s, move!); // events drive UI animation
```

States and moves are plain JSON, so the same code validates moves on the server.
