#!/usr/bin/env bash
set -euo pipefail

# Compile and bundle every contract simulator the hub hosts, plus Upgrade Check. Needs compactc on PATH.
# The simulators evaluate the contract's rules and never prove, so the circuit keys
# are skipped here. Each app's own workflow still does the full compile.
cd "$(dirname "$0")/.."

for app in nightpass silent-gavel escrow eligibility payroll rosca nightward veil-vote; do
  npm ci --prefix "apps/$app"
  compactc --skip-zk "apps/$app/contract/$app.compact" "apps/$app/managed/$app"
  npm run build --prefix "apps/$app"
done

# Upgrade Check reads compiled output, so it has no contract of its own.
npm ci --prefix apps/upgrade-check
npm run build --prefix apps/upgrade-check
