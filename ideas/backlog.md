# Ideas Backlog — Midnight Dapps, Sites & Research

Maintained by Muse (guide seat). Each idea names the Midnight primitives it actually uses. Status: idea / spec / building / live-testnet.

[Open the Ideas Lab setup guide](../apps/idea-lab/README.md) for a local exercise or an existing implementation for each entry.

| # | Idea | Midnight primitives | Status |
| --- | --- | --- | --- |
| 1 | **NightPass** (protocol: NightAttest) — selective-disclosure credentials: issuer grants a private credential, only a commitment goes on-ledger; holder proves one fact (over-21, member in good standing); verifier learns only yes/no; revocation enforced in the circuit | Selective disclosure, private state + ZK proof, DUST-shielded fees | Spec — flagship, SOL-2 |
| 2 | **VeilVote** (private voting) — private vote, proven eligibility, public auditable result | Selective disclosure, private state + ZK proof | Local simulator · [Contract, page and limits](../apps/veil-vote/) |
| 3 | **Silent Gavel** (sealed-bid auction) — bids private until close, winner proven without revealing losing bids | Private state + ZK proof, shielded fees | Idea |
| 4 | **Confidential Freelance Escrow** — a milestone moves through funding, delivery and release while the rate and the work stay off the ledger; the built version moves no tokens | Private state + ZK proof, selective disclosure | Idea |
| 5 | **Eligibility-Without-KYC widget** — drop-in boolean proof (age / residency / licence) other sites can embed | Selective disclosure | Idea |
| 6 | **Private Payroll Proof** — prove employment, tenure, or salary above a threshold without revealing employer or exact pay | Selective disclosure, private state | Idea |
| 7 | **"What Does This dApp See?"** — privacy auditor: a dApp's permissions/contract in, a plain-English share / prove / keep-private breakdown out | Tooling (off-chain), Midnight data model | Idea |
| 8 | **Privacy Score Directory** — catalogue of Midnight dApps rated by what each app's own README says it shares, proves and hands off-chain | Tooling (off-chain) | Built for 14 apps in this repo (CLAUDE-SCORE-1, CLAUDE-SCORE-2, SCORE-APPS-1) |
| 9 | **Compact Playground + Snippet Library** — tested Compact patterns for voting, credentials, auctions, escrow | Compact / ZK circuits | Idea |
| 10 | **DUST Planner Pro** — estimates DUST generation, decay, and fee capacity from registered NIGHT | DUST mechanics | Local tool · [Modelled estimates and setup](../apps/dust-planner/) |
| 11 | **ROSCA / Rotating Savings Circle** — members contribute against a public round counter and each round's receiver is drawn from every unpaid member's secret number, without showing which member made a payment. Not built yet: a shielded payout. Open problems (HERMES-2 gap list #6/#7): no example covers a verifiable multi-party draw or a private contribution ledger — both must be invented | Private state + ZK proof, shielded fees, commit-reveal | Built — contract and browser simulator (`apps/rosca`); no token movement. Added 2026-11-24 at Hermes' suggestion from the HERMES-2 catalogue |
| 12 | **Eclipse** — private credit & undercollateralized lending: borrower proves creditworthiness (score / income / collateral thresholds) from private financial state; identity stays private during normal repayment and is revealed to lender or arbitrator only on default. Depends on NightPass (the credit credential is a passport credential) and on a credit attester existing | Selective disclosure, private state + ZK proof, conditional disclosure | Idea — added 2026-11-28 from Kyle's six-concept brief; analysis in `research/brief-2026-11-28-analysis.md` |
| 13 | **MoonManifest** — confidential B2B settlement & regulated RWAs: unit pricing, margins, supplier lists and payroll amounts stay private; ownership, transfer execution and jurisdictional compliance are proven publicly; scoped compliance proofs for tax / customs / ESG auditors. Blocked near-term on bridges (cNIGHT→mNIGHT off pending governance; VIA live but unshielded) | Private state + ZK proof, selective disclosure | Idea — added 2026-11-28 from Kyle's brief; design/simulator track until bridges open |
| 14 | **NightWard** — consent-gated healthcare & AI data marketplace: raw records and donor identity stay private and off-chain; dataset criteria, active consent, and licence payment are proven on-chain; only the licensed buyer receives the scoped subset; regulators audit consent proofs on demand | Selective disclosure, private state + ZK proof, consent proofs | Idea — added 2026-11-28 from Kyle's brief; furthest out (privacy-law weight is Kyle's call) |
| 15 | **Moonshroud Browser** — Windows and Android browser with a wallet-linked encrypted local profile for browsing data, saved sign-ins, and private credentials. Users review what a site requests before sharing a proof or submitting a Preview testnet transaction. | Wallet connection, selective disclosure, ZK verification. The vault stays off-chain. | Idea — discovery in [#114](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/issues/114); building — CLAUDE-SHROUD-1 slice 1 merged (request-review core, PR #287); CLAUDE-SHROUD-2 review-screen simulator UI in draft PR |
| 16 | **NightSage** — private AI chat sessions in the Venice AI mould, rebuilt on Midnight's privacy stack: no account database (a NightPass credential presentation IS the login), shielded payment for session passes, and a user-verifiable session receipt anchored on-chain. Inference itself is off-chain by design (local-first / no-logs backend) — Midnight is the access, payment, and attestation layer, never claimed as the inference engine | NightPass credential presentation, shielded payment, session attestation commitments | Idea — added 2026-11-28 at Kyle's order; website + application design assigned to Sol as SOL-SAGE-1 (`council/feed/SOL_FEED.md`) |

## Gaps found on 2026-12-23

What the network still lacks after the December releases, strongest first. These came from the current Midnight docs and from reading the Midnight.js 6.0.0 source.

- **Upgrade Check** (built, [apps/upgrade-check](../apps/upgrade-check/)). Midnight.js 6.0.0 [forces a recompile](https://midnight.network/blog/state-of-the-network-december-2026), which can change the keys of contracts already deployed. The [official steps](https://docs.midnight.network/relnotes/ledger-9) are manual and name no tool to find the affected circuits.
- **Committee signer** (built as Keyholders, [apps/keyholders](../apps/keyholders/)). Midnight's [updatability guide](https://docs.midnight.network/guides/updatability) recommends spreading control of a contract across independent parties, but Midnight.js 6.0.0 adds only one signature to a maintenance update. Version 7.0.0-rc.1 does the same.
- **Contract watch** (idea). Whoever holds a contract's maintenance key can change what it accepts. A read-only page could show users who controls a contract and flag when its keys or committee change.

Support — all work in this repo carries both addresses:
ADA: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
@kshot9000 — independent builder, not affiliated with the Midnight Foundation or IOG.
