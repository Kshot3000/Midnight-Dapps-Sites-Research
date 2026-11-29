# NightWard consent contract simulator

NightWard is a consent-gated data marketplace design: a donor's records stay private and off-chain, and the chain proves only the consent around them. A data controller (the issuer) grants a scoped consent credential — a purpose code and a criteria class bound into the credential commitment, the consent window's end bound into the Merkle leaf as its expiry epoch. A buyer can then be shown a yes/no that a live consent covers the scope they are asking about, and record a licence against it; a regulator (auditor) can be shown the same yes/no on demand. The records, the donor's identity, and every un-asked scope field never enter the contract.

The local simulator uses the Compact runtime against a simulated ledger. It generates no proofs, connects to no wallet or network, moves no tokens, delivers no data, and handles no real health records or real datasets — the fixtures are two invented donors with enum scope codes. Design base: the NightPass credential pattern (CLAUDE-NP-1 — commitment, Merkle-leaf expiry binding, revocation, fresh-challenge presentation), with the scope bound into the commitment following GROK-30's feasibility brief (`research/nightward-feasibility.md`), which names that binding as invented against HERMES-2 gaps 1 and 5. The licence-plus-presentation composition is likewise invented; no official Midnight example ships a consent marketplace.

## The honesty boundary — read this first

- **A proof shows the issuer attested the consent. It does not show the consent was informed, freely given, or lawful**, and an on-chain consent proof is **not legal compliance** — not with health-data law, research-ethics rules, or any other statute. Whether this design may be used for real data, in any jurisdiction, is the owner's legal call, not something a circuit can settle.
- **The records are never on Midnight.** Delivery of a licensed subset is an off-chain channel with its own trust assumptions (the contract cannot check that delivered bytes match a commitment — the proof cannot see inside a ciphertext). This slice models no delivery at all.
- **Revocation stops new licences and new presentations. It cannot claw back a subset already delivered**, cannot prove a buyer deleted a copy or un-trained a model, and does not erase licences already recorded — the test suite asserts exactly that.
- **Disclosure is holder-mediated.** The donor must be present and answer each fresh challenge themselves. There are no passive viewing keys and no silent background checks; an auditor sees only the scope they asked about, only when the holder presents it.
- **Licence payment amounts recorded here are public values** (as an unshielded payment amount would be). No tokens move in this slice; the recorded amount is a simulator stand-in for a payment step.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/nightward
compact update 0.36.1
npm ci
npm run compile
npm test
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The compile step generates circuit keys in the ignored `managed/nightward/` directory.

## Three-role simulator UI

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Issuer** (the data controller: grant Alice's and Bob's consents, revoke, advance the epoch), **Donor** (present against the buyer–auditor's fresh challenge, in scope or — for Alice asking about purpose 2 — out of scope, so visitors can see the rejection that consumes nothing) and **Buyer–Auditor** (issue a fresh challenge, record a licence as Alice, present an audit as Bob; buyer and auditor share the contract's one accepted-challenges set). Each circuit call carries only that role's secrets, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (Alice consented to purpose 1 “AI training” / class 1 “cohort A”, Bob to purpose 2 “clinical research” / class 2 “cohort B”, consent windows ending at epoch 3) so the panels can share one widget flow; the secrets and scope witnesses stay in the tab's memory and never land on the simulated ledger — only commitments, status records, licences and accepted challenges are public there. Licences recorded from the UI use a fresh random licence id and a fixed payment of 250 per call — a public simulator stand-in; no tokens move. It generates no proofs, connects to no wallet or network, delivers no data, and — as the honesty boundary above states — a consent proof is not legal compliance and revocation cannot claw back data already delivered off-chain.

```sh
cd apps/nightward
npm run compile
npm run build
npm run test:browser
```

## How the proof works in this slice

- **Grant.** Issuer only. The issuer computes the consent commitment from the holder's secret plus the consented purpose code and criteria class (all stay off-ledger; only the commitment is granted) plus a window-end epoch, bound into the Merkle leaf exactly as in NightPass — the holder cannot extend it.
- **Present criteria.** The buyer issues a fresh, nonzero challenge and states the scope they are asking about (purpose + criteria class, disclosed arguments — the asker names their question). The holder's circuit recomputes the commitment from their secret and both witness scope fields, proves the leaf is in the current active tree, checks the window has not ended, and asserts the committed scope equals the asked scope exactly. The only disclosed answer is the boolean of the circuit succeeding. An accepted challenge is recorded so it cannot be replayed.
- **Out of scope.** The presentation rejects and consumes nothing — the same challenge can still be answered in scope.
- **Licence.** As present-criteria, plus a fresh licence id and a positive disclosed payment amount; the licence (id, asked scope class, payment) is recorded on the ledger. A licence id cannot be recorded twice.
- **Present audit.** The auditor's shape of the same presentation: a fresh challenge, a yes/no on the asked scope, tallied separately in `auditCount`. A spent challenge cannot be reused by any presentation type.
- **Revoke / expiry.** After revocation or past the window's end, presentations and licences fail. Licences recorded before revocation stay recorded — see the honesty boundary above.

## Status

| Claim | Evidence in this slice |
| --- | --- |
| Scoped consent grant | Compiled local simulator. Only the issuer can grant; zero, duplicate and already-closed windows reject. |
| In-scope criteria boolean | Compiled local simulator. A donor granted purpose 1 / class 1 answers that scope once per fresh challenge; replay rejects. |
| Out-of-scope rejection | Compiled local simulator. Asking about purpose 2 or class 2 against a purpose 1 / class 1 consent rejects and leaves the challenge unconsumed. |
| Scope binding | Compiled local simulator. Presenting with any purpose or class other than the granted pair — wider or narrower — computes an ungranted commitment and rejects. |
| Licence recording | Compiled local simulator. A licence records its id, asked scope class and public payment against a live in-scope consent; duplicate ids and zero payments reject; out-of-scope licences record nothing. |
| Records / donor privacy | Compiled local simulator. The public ledger fields carry no records, dataset, donor or scope-witness value after grant, presentation and licence; only commitments, status records, licences and accepted challenges are public. |
| Auditor presentation | Compiled local simulator. One presentation per fresh challenge across all presentation types; the auditor cannot widen the question beyond the granted scope. |
| Expiry and revocation | Compiled local simulator. Presentations and licences fail past the window end and after revocation; a self-extended window fails the leaf-path check; other donors are unaffected; a licence recorded before revocation stays recorded. |
| Three-role simulator UI | Browser simulator over the same compiled contract: issuer / donor / buyer–auditor panels, in-scope presentation and replay rejection, out-of-scope rejection leaving the challenge unconsumed, licence recording and audit presentation, exact attribution footer at desktop and mobile widths. Simulated ledger only — no proofs, no wallet, no network. |
| Delivery, proving, live run | Open. Off-chain delivery channels, real proving and a Preview testnet run are separate later work, and the legal surface is the owner's call before any real-data use. |

Pattern references: [NightPass](../nightpass/) (the credential core this builds on), [Private Payroll Proof](../payroll/) (two-fact commitment sibling), [`research/nightward-feasibility.md`](../../research/nightward-feasibility.md) (GROK-30 — the design and honesty source for this slice).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
