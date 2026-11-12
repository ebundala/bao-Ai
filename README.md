# Bao

Cross-platform mancala games — Bao (la Kujifunza, la Kiswahili), Kalah and Oware — with
local play vs AI, pass-and-play, and online play with friends (Firebase).

## Layout

| Path | What |
|---|---|
| `packages/engine` | Pure TypeScript rules engine shared by app, server and AI |
| `packages/ai` | Bots: easy (random), medium (greedy), hard (alpha-beta) |
| `apps/mobile` | Expo app for iOS / Android / web *(milestone M2)* |
| `functions` | Firebase Cloud Functions: authoritative moves, matchmaking, invites *(M4)* |
| `legacy/cocos` | Original 2017 Cocos Creator prototype, kept for reference |

## Development

```sh
pnpm install
pnpm test        # all package tests
pnpm typecheck
```

## Engine API

```ts
import { getVariant } from '@bao/engine';

const v = getVariant('kalah');
let s = v.initialState();
const [move] = v.legalMoves(s);
const { state, events } = v.applyMove(s, move!); // events drive UI animation
```

States and moves are plain JSON, so the same code validates moves on the server.
