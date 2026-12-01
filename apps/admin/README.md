# Bao admin portal

A small web page for the app's remote settings, served by Firebase Hosting at
`/admin/` (https://bao-mancala.web.app/admin/):

- **Boards** (`config/shop`): names, prices, colours, Pro and on-sale flags, order,
  and wood and pit textures.
- **Game settings** (`config/settings`): the economy (starting coins, stake tables,
  house cut, daily streak, Pro multiplier, ad rewards and refills), leagues (fees,
  lengths, player limits, prize split, points), online play (time per move,
  matchmaking wait, computer-game offer, invite lifetime, rating K), chat limits and
  how often ads show between games. The form is drawn from `SETTINGS_SPEC` in
  `packages/engine/src/settings.ts`: add a setting there and it appears here.
- **Coin bags** are managed in the stores; the portal's Coin bags page explains how.

The server reads the settings at most every 30 seconds; the app watches them live and
keeps the last copy for offline starts. Games and leagues keep the house cut, prize
split, points and time per move they started with.

## Who can use it

Only the Google Cloud project's **Owners**. The page has no privileges of its own:
every read and save goes through the `admin*` Cloud Functions, which check the
project's IAM policy on each call (cached for five minutes). To give someone
access, make them an Owner in the Google Cloud console (IAM); to take it away,
remove the role.

## Setup (once)

1. **Google sign-in**: Firebase console → Authentication → Sign-in method →
   enable Google.
2. **Cloud Storage** (for texture uploads): Firebase console → Storage → Get started.
3. **IAM read access for the functions**: the functions' service account must be
   able to read the project's IAM policy. The default compute service account
   usually has Editor, which is enough. If the portal says it couldn't check the
   owners, grant that account the Viewer role.
4. **Deploy**: `firebase deploy --only functions,firestore:rules,storage,hosting`.
   Hosting's predeploy copies this folder into the site at `/admin/`.

## How saving works

- A save is checked in full (ids, names, prices, colours, textures; Classic must
  stay free). Problems are listed and nothing is written until they're fixed.
- If someone else saved since you loaded the page, your save is refused: reload
  and make your changes again.
- Uploaded textures are scaled down in the browser (1600 px for wood, 512 px for
  pits) and saved as WebP in Storage under `textures/`, named by their content.

## Local testing

Run the emulators with a demo project and name the test admins in
`functions/.env.demo-bao` (the emulator can't read IAM):

```
ADMIN_EMAILS=owner@example.com
```

On `localhost` the page talks to the Auth, Functions and Storage emulators.
