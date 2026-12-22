#!/usr/bin/env bash
# Read only: opens public pages, without an account.
set -euo pipefail
url="${PRODUCTION_URL:-https://mygym-tan.vercel.app}"

check() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --retry 3 --retry-all-errors --max-time 20 "$url$1") || true
  echo "$1 $code"
  if [ "$code" != "$2" ]; then
    echo "::error::$1 answered $code instead of $2"
    exit 1
  fi
}

check /login 200
check /manifest.webmanifest 200
# Without a session, private pages lead to the login.
check /dashboard 307
