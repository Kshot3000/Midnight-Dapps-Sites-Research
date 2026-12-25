# Midnight work from my other repositories

Copies of the Midnight projects I built in separate repositories, gathered here on 2026-12-23. The original repositories stay where they are, and live sites still run from them. [`sources.json`](sources.json) records the exact commit each copy came from.

"Checked" means the result was reproduced on the copy on 2026-12-23. Anything else is what the project's own documents report. None of these projects has had an outside security audit.

## Contracts and dApps

| Project | What it does | Where it stands |
| --- | --- | --- |
| [ShieldPass](shield-pass/) · [original](https://github.com/Kshot3000/ShieldPass) | Lets a dApp check KYC, sanctions, country and age rules and learn only pass or fail | Reports a Preprod testnet deployment from October on the older Ledger 8 stack. Checked: 22 tests pass, and the contract compiles on 0.36.1. Needs redeploying on the current stack. |
| [PlutusShield](plutus-shield/) · [original](https://github.com/Kshot3000/PlutusShield) · [site](https://kshot3000.github.io/PlutusShield/) | DeFi insurance: Cardano holds the money, Midnight keeps policies and claims private | Reports live Cardano Preview pools and a Midnight Preprod claim flow. Checked: 283 SDK, Midnight and relay tests pass, and both Compact contracts compile on 0.36.1. The Cardano (Aiken) tests were not run. |
| [Tesseract signature demo](tesseract-midnight-demo/demo/midnight-preview/) · [original](https://github.com/Kshot3000/Tesseract) | Verifies a post-quantum signature inside a Midnight contract | Reports successful transactions on Preview testnet. Needs compiler 0.37.0, so it was not run here. Only the Midnight demo is copied; the consensus research stays in Tesseract. |
| [Nocturnals contracts](nocturnals-contracts/contracts/midnight/) · [original](https://github.com/Kshot3000/Nocturnals) · [game](https://kshot3000.github.io/Nocturnals/) | Card issuing, match results and rewards for the Nocturnals card game | Checked: all three compile on 0.36.1. The game itself is over 200 MB and still changing, so it stays in its own repository. |
| [UMBRA](umbra/) · [original](https://github.com/Kshot3000/UMBRA) | GPU research prototype for computing on encrypted data shared between users | Checked: 123 core tests pass on CPU, and the tally contract compiles on 0.36.1. The GPU results are the project's own. |
| [NIGHT-ERGO](night-ergo/) · [original](https://github.com/Kshot3000/NIGHT-ERGO) | Design for a bridge between Ergo and Midnight | Offline prototype. Checked: 4 simulation tests pass, but the contract does **not** compile on 0.36.1 (it is written for an older language version). |
| [DarkLaunch](darklaunch/) · [original](https://github.com/Kshot3000/DarkLaunch) | Token launchpad: one-time mint, fair distribution, vesting | Plan and landing page. No contract or app code yet. |

## Wallets and messengers

| Project | What it does | Where it stands |
| --- | --- | --- |
| [Shade Wallet](shade-wallet/) · [original](https://github.com/Kshot3000/Shade-Wallet) | Midnight wallet that unlocks only at a place you choose | Reports working on Preview testnet as a browser extension; refuses mainnet. Checked: 382 offline tests pass. |
| [Eclipse Wallet](eclipse-wallet/) · [original](https://github.com/Kshot3000/Eclipse-Wallet) · [site](https://kshot3000.github.io/Eclipse-Wallet/) | Browser wallet for Cardano, Bitcoin and Midnight | Checked: 159 tests pass. Its README says NIGHT balances are missing and nodes do not accept its NIGHT sends. Not related to "Eclipse", the lending idea in the backlog. |
| [Night Messenger](night-messenger/) · [original](https://github.com/Kshot3000/Night-Messenger-) · [site](https://kshot3000.github.io/Night-Messenger-/) | Messenger design with optional wallet connection | Local preview: messages are not encrypted or delivered. Checked: 19 tests pass. |
| [Nocturne](nocturne/) · [original](https://github.com/Kshot3000/nocturne) · [site](https://kshot3000.github.io/nocturne/) | Messenger and mailbox encrypted in the browser | Demo: contacts and coin sends are simulated. Checked: 10 tests pass. |

## Tools, labs and research

| Project | What it does | Where it stands |
| --- | --- | --- |
| [Midnight dashboards](midnight-dashboards/) · [original](https://github.com/Kshot3000/Cardano-Midnight-Qwen-Builder) · [site](https://kshot3000.github.io/Cardano-Midnight-Qwen-Builder/) | 14 browser tools for watching the network (blocks, bridge, contracts, governance, validators and more), checking NIGHT and building DIDs, plus two agent-escrow tools | Checked: 451 tests pass. Live data feeds were not checked. The seven Cardano-only apps were left out. |
| [GrokBot lab](grokbot-lab/) · [original](https://github.com/Kshot3000/Midnight-GrokBot-Agent) · [site](https://kshot3000.github.io/Midnight-GrokBot-Agent/) | 14 demo studios (ballot, sealed bids, invites, escrow and others), a Lace wallet kit, Compact examples and developer notes | Local demos on the older Ledger 8 stack. Checked: the 12 studios with tests, the wallet kit and the metrics package pass. The `preprod-hello-stub` package's test command fails, in the original too. |
| [SHA-256 challenge](sha256-challenge/) · [original](https://github.com/Kshot3000/Midnight-Challenges-) | Entry for the zkGolf Midnight SHA-256 circuit contest | Reports a verified score of 378,979. Not rerun here. |
| [GPU prover tests](gpu-prover-tests/) · [original](https://github.com/Kshot3000/Midnight-Prover-Gpu-Tests-for-BIG-HOSSSS-) | RTX 3090 benchmark records for Midnight's optional CUDA prover | Records only. |
| [Prover site](prover-site/) · [original](https://github.com/Kshot3000/midnight-prover-site) · [site](https://prover.kshot.tech) | Website for the Android prover in [`apps/android-prover`](../apps/android-prover/) | Live from its original repository. |
| [Privacy4All](privacy4all/) · [original](https://github.com/Kshot3000/Privacy4All) · [site](https://kshot3000.github.io/Privacy4All/) | Earlier Midnight hub, with six guides and a set of privacy calculators | Checked: its test script passes. |

## Kept as links

- [nightdream.xyz](https://github.com/Kshot3000/nightdream.xyz) runs the live [Cardano and Midnight analytics site](https://nightdream.xyz/) and still changes, so a copy here would go stale.
- Forks of official Midnight repositories hold pull requests to those projects, not separate apps.

## Overlaps to settle before building more

- ShieldPass, [NightPass](../apps/nightpass/) and [Eligibility](../apps/eligibility/) all prove facts about a person.
- The dashboards' [Contract Watch](midnight-dashboards/apps/midnight-contracts/) already covers part of a contract-monitoring tool.
- The GrokBot ballot, sealed-bid and escrow studios overlap VeilVote, [Silent Gavel](../apps/silent-gavel/) and [Escrow](../apps/escrow/).

## Updating the copies

```sh
node scripts/import-projects.mjs                       # restore every copy at its recorded commit
node scripts/import-projects.mjs shade-wallet --latest # take the newest version of one project
git add -f projects                                    # -f keeps the recorded .log files
```

The import replaces a project's whole folder, so make changes in the original repository, or drop the project from `sources.json` once this copy becomes the main one. It changes three things in the copies: my full name becomes "kshot", my email becomes "@kshot9000", and home folder names in recorded paths become "user". `CNAME` files are left out. Links to a project's own site or repository still point to the original.

## Licences

Each project keeps the licence in its own folder. MIT: PlutusShield (its Midnight contracts are Apache-2.0), UMBRA, NIGHT-ERGO, Shade Wallet, Night Messenger, the dashboards and the GrokBot lab. Apache-2.0: the others, except the SHA-256 challenge. Its original has no licence file, and its notes say it studied other contestants' public entries and follows one of them in its experiments, so it gets a licence only once it is clear which code is mine to license.

---

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Independent builder — not affiliated with the Midnight Foundation or IOG. — @kshot9000
