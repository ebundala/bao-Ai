#!/usr/bin/env bash
# Runs Bao's backend on this machine with the Firebase emulators, published through
# shopcare's nginx as *--bao.shopcare.store (see infra/remote-emulators/bao.conf).
#
#   scripts/remote-emulators.sh proxy     run Bao's own nginx (infra/remote-emulators/docker-compose.yml)
#   scripts/remote-emulators.sh proxy down  stop it
#   scripts/remote-emulators.sh install   OR add the site to shopcare's nginx instead (pick one)
#   scripts/remote-emulators.sh start     run the emulators (data kept in .emulator-data/)
#   scripts/remote-emulators.sh web       build the web app for shopcare.store and serve it
#
# The emulators listen on 172.17.0.1 (the address containers reach as host.docker.internal),
# so they are reachable through nginx but not from the local Wi-Fi network.
set -euo pipefail
cd "$(dirname "$0")/.."

SHOPCARE_DIR="${SHOPCARE_DIR:-$HOME/projects/shopcare}"
NGINX_SITES="$SHOPCARE_DIR/db/webserver/nginx-conf/worktrees"
BIND="${BAO_EMULATOR_BIND:-172.17.0.1}"
DOMAIN="${BAO_DOMAIN:-shopcare.store}"

nginx_container() { docker ps --format '{{.Names}}' | grep -E 'webserver' | head -1; }

case "${1:-}" in
  install)
    [ -d "$NGINX_SITES" ] || { echo "No $NGINX_SITES (set SHOPCARE_DIR)"; exit 1; }
    cp infra/remote-emulators/bao.conf "$NGINX_SITES/bao.conf"
    echo "Installed $NGINX_SITES/bao.conf"
    if c=$(nginx_container) && [ -n "$c" ]; then
      docker exec "$c" nginx -t && docker exec "$c" nginx -s reload && echo "Reloaded nginx in $c"
    else
      echo "shopcare's nginx isn't running; it will load bao.conf when it starts."
    fi
    ;;
  proxy)
    if [ "${2:-up}" = "down" ]; then
      exec docker compose -f infra/remote-emulators/docker-compose.yml down
    fi
    exec docker compose -f infra/remote-emulators/docker-compose.yml up -d
    ;;
  start)
    pnpm --dir functions build
    [ -f functions/.secret.local ] || printf 'REVENUECAT_WEBHOOK_AUTH=%s\n' "$(openssl rand -hex 24)" > functions/.secret.local
    mkdir -p .emulator-data
    exec npx --prefix functions firebase emulators:start \
      --config firebase.remote.json --project demo-bao --only auth,firestore,functions \
      --import .emulator-data --export-on-exit .emulator-data
    ;;
  web)
    # Command-line env wins over apps/mobile/.env, so this build always targets the emulators.
    (cd apps/mobile && EXPO_PUBLIC_FIREBASE_PROJECT_ID=demo-bao EXPO_PUBLIC_EMULATOR_HTTPS_DOMAIN="$DOMAIN" \
      EXPO_PUBLIC_WEB_URL="https://app--bao.$DOMAIN" npx expo export --platform web --output-dir dist)
    exec node scripts/serve-web.mjs apps/mobile/dist "$BIND" 19006
    ;;
  *)
    sed -n '2,12p' "$0"; exit 1 ;;
esac
