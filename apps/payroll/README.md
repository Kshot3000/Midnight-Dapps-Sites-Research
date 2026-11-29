# Private Payroll Proof contract simulator

Payroll Proof answers the questions a lender, landlord or benefits verifier actually needs — *is this person employed at a salary above our threshold? have they been there at least this long?* — without revealing the employer or the exact pay. An employer or payroll provider (the issuer) attests two facts once — annual salary and tenure in months — and both are bound into a single credential commitment; the holder later answers a verifier's fresh challenge by proving in a compiled Compact circuit that one attested fact meets the verifier's public threshold. Both facts are witnesses: neither is ever a circuit argument and neither lands on the ledger. The only disclosed fact is the comparison result.

The local simulator uses the Compact runtime against a simulated ledger. It generates no proofs, connects to no wallet or network, and checks no real-world payroll record: the issuer's attestation is the trust anchor, and this slice does not verify the issuer's own records. The three-role simulator UI below runs the same contract in the browser.

Design base: the NightPass credential pattern (CLAUDE-NP-1 — commitment, Merkle-leaf expiry binding, revocation, fresh-challenge presentation) with two attested facts in one commitment, generalising the single-attribute threshold shape of the Eligibility widget (CLAUDE-ELIG-1). GROK-25's feasibility brief for this idea has since merged (`research/payroll-proof-feasibility.md`, PR #160); where this slice anticipated it, the choices are labelled below. Salary figures in the tests are whole currency units per year, by simulator convention only.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/payroll
compact update 0.36.1
npm ci
npm run compile
npm test
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The compile step generates circuit keys in the ignored `managed/payroll/` directory.

## Three-role simulator UI

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Issuer** (issue Alice's and Bob's credentials, revoke, advance the epoch), **Holder** (present a salary proof or a tenure proof against the verifier's fresh challenge) and **Verifier** (issue a fresh challenge under its public policies: salary threshold 50000, tenure threshold 24 months). Each circuit call carries only that role's secrets, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (Alice attested salary 85000 / tenure 30 months, Bob attested 42000 / 8 months, credentials expiring at epoch 3) so the panels can share one flow; the facts and secrets stay in the tab's memory and never land on the simulated ledger — only commitments, status records and accepted challenges are public there. It generates no proofs, connects to no wallet or network, and checks no real-world payroll record.

```sh
cd apps/payroll
npm run compile
npm run build
npm run test:browser
```

## How the proof works in this slice

- **Issue.** Issuer only. The issuer computes the credential commitment from the holder's secret plus the attested salary and tenure (all stay off-ledger; only the commitment is issued) plus an expiry epoch, bound into the Merkle leaf exactly as in NightPass — the holder cannot extend it.
- **Present compensation / tenure.** The verifier issues a fresh, nonzero challenge. The holder's circuit recomputes the commitment from their secret and both witness facts, proves the leaf is in the current active tree, checks the credential has not expired, and asserts `salary >= threshold` (or `tenureMonths >= threshold`). The threshold is the verifier's public policy, so it is a disclosed argument; the facts are not. Each presentation recomputes the full commitment from both witnesses, so the un-asked fact stays private too. An accepted challenge is recorded so it cannot be replayed; `acceptedCount` tallies successful proofs.
- **Below threshold.** The presentation rejects and consumes nothing — the same challenge can still be answered by a holder who meets the threshold.
- **Revoke / expiry.** Payroll facts go stale: the issuer bounds staleness with short-lived credentials and refreshes them by re-issuing, and revokes when employment ends — after revocation, presentations fail. Presentations also fail once the epoch passes the credential's expiry.

## Honesty boundaries

- **Holder-mediated disclosure only.** There is no passive employer feed and no viewing key: the holder must be present and answer each fresh challenge themselves. A verifier cannot query this contract about a person who is not there.
- **The boolean is the whole answer.** The verifier learns that the threshold was met for its challenge — not the salary, not the tenure, not the employer's identity (only the issuer's key digest is on the ledger), and not whether the same holder answered another verifier's challenge.
- **Attestation is not verification.** A proof shows the issuer *attested* the fact and that the attested value meets the threshold. It does not show the underlying payroll record was honest — whether the issuer's records are accurate is the issuer's off-chain responsibility and is not claimed here.
- **Who can honestly issue.** An employer or payroll provider can attest facts from its own records; a bank could attest deposit regularity, which is a different fact. This slice does not pick an issuer for any real deployment — that is a product decision, covered in GROK-25's brief (`research/payroll-proof-feasibility.md`).
- **Simulated only.** No proofs are generated, no wallet connects, nothing is submitted to any network. Preview and Preprod are testnets wherever a later live slice names them.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Salary threshold boolean | Compiled local simulator. A holder attested 85000 meets a threshold of 50000 and the challenge is accepted once; replaying the challenge rejects. A holder attested 42000 rejects against 50000 and the challenge stays unconsumed. |
| Tenure threshold boolean | Compiled local simulator. A holder attested 30 months meets a 24-month threshold; a holder attested 8 months rejects against 24 and meets 6. |
| Fact binding | Compiled local simulator. Presenting with any salary or tenure other than the attested pair — higher or lower — computes an unissued commitment and rejects. |
| Fact + employer privacy | Compiled local simulator. The public ledger fields carry no salary, tenure or employer value after issue and presentation; only commitments, status records and accepted challenges are public. |
| Expiry and revocation | Compiled local simulator. Presentation fails past the expiry epoch and after revocation; a self-extended expiry fails the leaf-path check; other holders are unaffected. |
| Three-role simulator UI | Browser simulator over the same compiled contract: issuer / holder / verifier panels, salary and tenure thresholds met and unmet, replay rejection, revocation and expiry paths, exact attribution footer at desktop and mobile widths. |
| Proving, live run | Open. Real proving and a Preview testnet run are separate later work. |

Pattern references: [NightAttest](../nightattest/) (the credential core this generalises), NightPass (CLAUDE-NP-1), Eligibility widget (CLAUDE-ELIG-1, in review), [Compact pattern outline](../../research/compact-patterns-outline.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
