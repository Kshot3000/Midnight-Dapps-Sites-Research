#!/usr/bin/env bash
set -euo pipefail

# Full compile, with the proving keys, of the contracts that run.mjs uses.
cd "$(dirname "$0")"
apps=("$@")
[ ${#apps[@]} -gt 0 ] || apps=($(basename -s .mjs apps/*.mjs))
for app in "${apps[@]}"; do
  # These hold or move coins, so the page's own sender runs them, with the page's proving files.
  # So do a group's vote, a guest list, a real box and a real study, which lock their words there.
  case "$app" in escrow|payday|real-circle|group-vote|guest-list|real-box|real-consent|funded-auction)
    folder="../../apps/$(case "$app" in payday) echo payroll;; real-circle) echo rosca;; group-vote) echo veil-vote;; guest-list) echo nightpass;; real-box) echo blackbox;; real-consent) echo nightward;; funded-auction) echo silent-gavel;; *) echo "$app";; esac)"
    npm ci --prefix "$folder"
    [[ "$app" =~ ^(group-vote|guest-list|real-box|real-consent)$ ]] || compactc --skip-zk ../../apps/escrow/contract/test-dollars.compact "$folder/managed/test-dollars"
    compactc --skip-zk "$folder/contract/$app.compact" "$folder/managed/$app"
    npm run keys --prefix "$folder"
    continue;;
  esac
  contract="$app"
  if [ "$app" = blackbox ]; then
    # Its run uses the app's own code for the list of insiders.
    contract=threshold-escrow
    npm ci --prefix ../../apps/blackbox
    compactc --skip-zk ../../apps/blackbox/contract/threshold-escrow.compact ../../apps/blackbox/managed/threshold-escrow
  fi
  compactc "../../apps/$app/contract/$contract.compact" "managed/$app"
done
