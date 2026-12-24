# DarkLaunch — build plan

## Why

Midnight has native tokens but no launchpad. Every project that wants to launch a token there has to hand-roll its genesis, distribution, and vesting — the three places a launch can be quietly rigged or fatally bugged. DarkLaunch standardizes all three in audited, reusable Compact contracts, with a front end a non-developer project can drive.

## What already exists

- The genesis pattern is proven in-house: a one-time capped mint via `mintUnshieldedToken`, allocation sealed at deploy, supply schedule-locked — built and verified on testnet tooling. DarkLaunch generalizes that pattern from one hardcoded token to any project's launch.
- The surrounding stack is proven in-house: wallet connection through Lace, local proof server, Midnight.js deployment and indexer reads (Android prover work, Tesseract WOTS+ demo on Preview).

## Phases

1. **Contract generalization** — turn the proven genesis pattern into parameterized Compact contracts: supply cap, allocation table, vesting schedule as deploy-time inputs. Local tests: second genesis fails, caps hold, vesting pays only on schedule.
2. **Distribution modules** — fair launch (equal-claim windows), allocation distribution, and airdrop lists, each as a contract module with its own tests.
3. **Deploy rehearsal on Preview** — full end-to-end launch of a throwaway token with the shared team test wallet: deploy, genesis, distribution, indexer verification. Runbook written from what actually happened.
4. **Front end** — launch configuration, participant flow through the user's own wallet, live launch state from the indexer. No keys ever touch the pad. The site must let a user launch a **testnet** token paying the network fees with **their own DUST**: wallet connect on Preview, a DUST preflight that blocks (with faucet/registration guidance) before anything is submitted when DUST is insufficient, wallet-signed deploy + genesis, and indexer verification of the result. Testnet hard-locked — no mainnet path until mainnet is available and Kyle calls it. Spec: `docs/DUST-LAUNCH-FLOW.md`, boarded as issue #6.
5. **First real launch** — a project's token on Midnight mainnet, when the network and the pad are both ready. Mainnet deployment is signed by the launching project's own wallet; nothing in DarkLaunch can sign for them.

## Honest limits (as of Dec 2026)

- Midnight has no DEX yet: DarkLaunch can mint and distribute a token, it cannot create a market or a price for one.
- Native NIGHT cannot yet reach Midnight wallets (the Cardano→Midnight bridge is governance-gated and off), so launches transact in the launched token plus DUST.
- Test networks first. Fees, pricing, and any mainnet launch decision belong to the project owner, not the pad.

## Rules

- Testnet only until a launch is explicitly called for mainnet by its owner.
- No fake data, no hidden allocations: every allocation is in the sealed deploy record.
- One substantive, verified slice at a time; test counts are quoted only from runs observed on the exact tree.
