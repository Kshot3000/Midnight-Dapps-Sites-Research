#!/usr/bin/env bash
set -euo pipefail

# Compile and bundle every contract simulator the hub hosts, plus the bundled tools. Needs compactc on PATH.
# Most simulators evaluate the contract's rules and never prove, so the circuit keys
# are skipped here. Each app's own workflow still does the full compile.
cd "$(dirname "$0")/.."

# Escrow, Payroll, Savings Circle and Silent Gavel pay with test dollars, which are a contract of their own. So are a payday, a real circle, a real auction, a real vote, a real guest list, a real study and a real box.
for app in escrow payroll rosca silent-gavel; do compactc --skip-zk apps/escrow/contract/test-dollars.compact "apps/$app/managed/test-dollars"; done
compactc --skip-zk apps/payroll/contract/payday.compact apps/payroll/managed/payday
compactc --skip-zk apps/rosca/contract/real-circle.compact apps/rosca/managed/real-circle
compactc --skip-zk apps/silent-gavel/contract/funded-auction.compact apps/silent-gavel/managed/funded-auction
compactc --skip-zk apps/veil-vote/contract/group-vote.compact apps/veil-vote/managed/group-vote
compactc --skip-zk apps/nightpass/contract/guest-list.compact apps/nightpass/managed/guest-list
compactc --skip-zk apps/nightward/contract/real-consent.compact apps/nightward/managed/real-consent
for app in nightpass silent-gavel escrow eligibility payroll rosca nightward veil-vote; do
  npm ci --prefix "apps/$app"
  compactc --skip-zk "apps/$app/contract/$app.compact" "apps/$app/managed/$app"
  # A page with a real part ships the proving files of that part's circuits.
  npm run keys --if-present --prefix "apps/$app"
  npm run build --prefix "apps/$app"
done

# BlackBox's own page is a simulation without a contract. The page for a real box is next to it.
npm ci --prefix apps/blackbox
compactc --skip-zk apps/blackbox/contract/real-box.compact apps/blackbox/managed/real-box
npm run keys --prefix apps/blackbox
npm run build --prefix apps/blackbox

# These tools work on any contract, so they have none of their own to compile.
npm ci --prefix apps/upgrade-check
npm run build --prefix apps/upgrade-check
npm ci --prefix apps/keyholders
npm run build --prefix apps/keyholders

# These need the newer compiler that Midnight.js 6 works with.
for app in same-price veil-vote-cardano signed-nobody underpaid; do
  npm ci --prefix "apps/$app"
  "${COMPACTC_037:-compactc}" --skip-zk "apps/$app/contract/$app.compact" "apps/$app/managed/$app"
  # VeilVote for Cardano has a second contract, for the ballots that people start themselves.
  if [ -f "apps/$app/contract/open-ballot.compact" ]; then "${COMPACTC_037:-compactc}" --skip-zk "apps/$app/contract/open-ballot.compact" "apps/$app/managed/open-ballot"; fi
  # VeilVote, SamePrice and Underpaid make their small circuits' files this way, so their pages can send real answers.
  npm run keys --if-present --prefix "apps/$app"
  npm run build --prefix "apps/$app"
done

# This page needs the full compile, because it ships all of its circuits' proving files.
for app in renters-pass; do
  npm ci --prefix "apps/$app"
  "${COMPACTC_037:-compactc}" "apps/$app/contract/$app.compact" "apps/$app/managed/$app"
  npm run keys --if-present --prefix "apps/$app"
  npm run build --prefix "apps/$app"
done
