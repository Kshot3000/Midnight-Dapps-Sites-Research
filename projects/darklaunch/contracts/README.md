# Contracts

Compact contracts for DarkLaunch live here:

- **Genesis** — one-time capped mint with a sealed allocation (generalized from the proven DUSK `dusk-rewards` pattern).
- **Distribution** — fair-launch, allocation, and airdrop modules.
- **Vesting** — schedule-locked payouts for team/treasury shares.

Phase 1 (see `docs/PLAN.md`) parameterizes the genesis contract: supply cap, allocation table, and vesting schedule become deploy-time inputs.
