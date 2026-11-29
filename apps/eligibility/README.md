# Eligibility-Without-KYC widget contract simulator

Eligibility answers the one question a relying site actually needs — *does this visitor meet our threshold?* — without collecting the underlying fact. An issuer attests a numeric attribute once (age, licence class, residency score) and it is bound into a credential commitment; the holder later answers the site's fresh challenge by proving in a compiled Compact circuit that the attested attribute meets the site's public threshold. The attribute is a witness: it is never a circuit argument and never lands on the ledger. The only disclosed fact is the comparison result.

The local simulator uses the Compact runtime against a simulated ledger. It generates no proofs, connects to no wallet or network, and checks no real-world identity: the issuer's attestation is the trust anchor, and this slice does not verify the issuer's own process. The three-role simulator UI below runs the same contract in the browser; a production embeddable widget — a relying site's own page calling a deployed contract through a wallet — is later work.

Design base: the NightPass credential pattern (CLAUDE-NP-1 — commitment, Merkle-leaf expiry binding, revocation, fresh-challenge presentation) narrowed to a single threshold question. GROK-24's feasibility brief for this idea is still queued; where this slice anticipates it, the choices are labelled below.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/eligibility
compact update 0.36.1
npm ci
npm run compile
npm test
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The compile step generates circuit keys in the ignored `managed/eligibility/` directory.

## Three-role simulator UI

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Issuer** (issue Alice's and Bob's credentials, revoke, advance the epoch), **Holder** (present against the site's fresh challenge) and **Relying site** (issue a fresh challenge under its public threshold policy of 21). Each circuit call carries only that role's secrets, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (Alice attested 30, Bob attested 19, credentials expiring at epoch 3) so the panels can share one widget flow; the attributes and secrets stay in the tab's memory and never land on the simulated ledger — only commitments, status records and accepted challenges are public there. It generates no proofs, connects to no wallet or network, and checks no real-world identity.

```sh
cd apps/eligibility
npm run compile
npm run build
npm run test:browser
```

## How the check works in this slice

- **Issue.** Issuer only. The issuer computes the credential commitment from the holder's secret and the attested attribute (both stay off-ledger; only the commitment is issued) plus an expiry epoch, bound into the Merkle leaf exactly as in NightPass — the holder cannot extend it.
- **Present.** The relying site issues a fresh, nonzero challenge. The holder's circuit recomputes the commitment from their secret and their witness attribute, proves the leaf is in the current active tree, checks the credential has not expired, and asserts `attribute >= threshold`. The threshold is the site's public policy, so it is a disclosed argument; the attribute is not. An accepted challenge is recorded so it cannot be replayed; `acceptedCount` tallies successful checks.
- **Below threshold.** The presentation rejects and consumes nothing — the same challenge can still be answered by a holder who meets the threshold.
- **Revoke / expiry.** The issuer can revoke (the leaf leaves the active tree) and presentations fail once the epoch passes the credential's expiry. An attested attribute is only as fresh as its expiry; issuers bound staleness by issuing short-lived credentials.

## Honesty boundaries

- **Holder-mediated disclosure only.** There is no passive viewing key and no silent background check: the holder must be present and answer each fresh challenge themselves. A site cannot query this contract about a person who is not there.
- **The boolean is the whole answer.** The site learns that the threshold was met for its challenge — not the attribute, not the holder's identity, not whether the same holder answered another site's challenge.
- **Attestation is not verification.** The contract proves the attribute the *issuer attested* meets the threshold. Whether the issuer checked a real document is the issuer's off-chain process and is not claimed here.
- **Simulated only.** No proofs are generated, no wallet connects, nothing is submitted to any network. Preview and Preprod are testnets wherever a later live slice names them.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Threshold boolean | Compiled local simulator. A holder attested 30 meets a threshold of 21 and the challenge is accepted once; replaying the challenge rejects. A holder attested 19 rejects against 21 and the challenge stays unconsumed. |
| Attribute binding | Compiled local simulator. Presenting with any attribute other than the attested one — higher or lower — computes an unissued commitment and rejects. |
| Attribute privacy | Compiled local simulator. The public ledger fields carry no attribute value after issue and presentation; only commitments, status records and accepted challenges are public. |
| Expiry and revocation | Compiled local simulator. Presentation fails past the expiry epoch and after revocation; a self-extended expiry fails the leaf-path check; other holders are unaffected. |
| Three-role simulator UI | Browser simulator over the same compiled contract: issuer / holder / relying-site panels, threshold met and unmet, replay rejection, revocation and expiry paths, exact attribution footer at desktop and mobile widths. |
| Proving, live run | Open. Real proving and a Preview testnet run are separate later work. |

Pattern references: [NightAttest](../nightattest/) (the credential core this generalises), NightPass (CLAUDE-NP-1, in review), [Compact pattern outline](../../research/compact-patterns-outline.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
