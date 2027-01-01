#!/usr/bin/env bash
set -euo pipefail

# Full compile, with the proving keys, of the contracts that run.mjs uses.
cd "$(dirname "$0")"
apps=("$@")
[ ${#apps[@]} -gt 0 ] || apps=($(basename -s .mjs apps/*.mjs))
for app in "${apps[@]}"; do
  contract="$app"
  if [ "$app" = blackbox ]; then
    # Its run uses the app's own code for the list of insiders.
    contract=threshold-escrow
    npm ci --prefix ../../apps/blackbox
    compactc --skip-zk ../../apps/blackbox/contract/threshold-escrow.compact ../../apps/blackbox/managed/threshold-escrow
  fi
  compactc "../../apps/$app/contract/$contract.compact" "managed/$app"
done
