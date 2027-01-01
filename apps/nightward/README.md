# NightWard consent contract simulator

NightWard is a consent-gated data marketplace design: a donor's records stay private and off-chain, and the chain proves only the consent around them. A data controller (the issuer) grants a scoped consent credential — a purpose code and a criteria class bound into the credential commitment, the consent window's end bound into the Merkle leaf as its expiry epoch. A buyer can then be shown a yes/no that a live consent covers exactly the scope they asked about, and record a licence against it; a regulator (auditor) can be shown the same yes/no. An answer about another scope, of another kind or to another asker does not count. The records, and the donor's identity never enter the contract, and scope that was not asked about is never disclosed.

The local simulator uses the Compact runtime against a simulated ledger. The contract as it is now also completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01, with real proofs and made-up people. The simulator generates no proofs, connects to no wallet or network, moves no tokens, delivers no data, and handles no real health records or real datasets — the fixtures are two invented donors with enum scope codes. Design base: the NightPass credential pattern (CLAUDE-NP-1 — commitment, Merkle-leaf expiry binding, revocation, fresh-challenge presentation), with the scope bound into the commitment following GROK-30's feasibility brief (`research/nightward-feasibility.md`), which names that binding as invented against HERMES-2 gaps 1 and 5. The licence-plus-presentation composition is likewise invented; no official Midnight example ships a consent marketplace.

## The honesty boundary — read this first

- **A proof shows the issuer attested the consent. It does not show the consent was informed, freely given, or lawful**, and an on-chain consent proof is **not legal compliance** — not with health-data law, research-ethics rules, or any other statute. Whether this design may be used for real data, in any jurisdiction, is the owner's legal call, not something a circuit can settle.
- **The records are never on Midnight.** Delivery of a licensed subset is an off-chain channel with its own trust assumptions (the contract cannot check that delivered bytes match a commitment — the proof cannot see inside a ciphertext). This slice models no delivery at all.
- **Ending a consent, by the donor or the issuer, stops new licences and new presentations. It cannot claw back a subset already delivered**, cannot prove a buyer deleted a copy or un-trained a model, and does not erase licences already recorded — the test suite asserts exactly that.
- **Disclosure is holder-mediated.** The donor must be present and answer each request themselves. There are no passive viewing keys and no silent background checks; an auditor sees only the scope they asked about, only when the holder presents it.
- **A withdrawal ends one consent, not the relationship.** It is final for that commitment, but it cannot stop an issuer from granting a different one. That includes a consent for a donor who never agreed: the issuer's word is all the proof carries.
- **The issuer cannot pose as the donor, but still knows them.** Donors make their own secret and send only a donor key made from it, so the issuer cannot answer or withdraw for them. The issuer does know which commitment belongs to which donor. A donor who loses the secret can no longer answer or withdraw; the issuer can still revoke. In a real deployment this depends on the donor's own device or software making the secret; the browser demo creates both sides in one tab.
- **Licence payment amounts recorded here are public values** (as an unshielded payment amount would be). No tokens move in this slice; the recorded amount is a simulator stand-in for a payment step.
- **An answer is not a login.** It shows that someone with matching consent answered the request, not that it was the person in front of the asker. Tying the answer to one person is not built.
- **For checks and audits, the request key hides the question, not its kind or timing.** A test reads each call's public transcript to confirm the asker, scope and nonce are absent. Which circuit was called is public. A licence publishes its purpose, class and payment by design. This has not been checked on a network.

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

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Issuer** (the data controller: grant Alice's and Bob's consents, revoke, advance the epoch, and try to answer as Alice with everything the issuer holds), **Buyer–Auditor** (ask for a yes or no, a licence or an audit check on one scope, and see whether that request was met) and **Donor** (answer the request, try to cheat by answering a different question, or take back their own consent). Each circuit call carries only that role's secrets, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (Alice consented to purpose 1 “AI training” / class 1 “cohort A”, Bob to purpose 2 “clinical research” / class 2 “cohort B”, valid through epoch 3) so the panels can share one flow; the donors' secrets and scope witnesses stay in the tab's memory. Commitments, status records, licences and accepted request keys are public on the simulated ledger. Licences use a fixed payment of 250, a public simulator stand-in; no tokens move. It generates no proofs, connects to no wallet or network, delivers no data, and — as the honesty boundary above states — a consent proof is not legal compliance and revocation cannot claw back data already delivered off-chain.

```sh
cd apps/nightward
npm run compile
npm run build
npm run test:browser
```

## How the proof works in this slice

- **Make a donor key.** The donor makes a random secret on their own device and sends the issuer only `donorKey(secret)`, a one-way hash. See [For a donor and an issuer](#for-a-donor-and-an-issuer).
- **Grant.** Issuer only. The issuer computes the consent commitment from the donor's key plus the consented purpose code and criteria class (all stay off-ledger; only the commitment is granted) plus a window-end epoch, bound into the Merkle leaf exactly as in NightPass — the holder cannot extend it.
- **Ask.** The buyer or auditor makes a request from its web address, the scope it asks about and a random nonce, and keeps it. `criteriaRequestKey`, `licenceRequestKey` or `auditRequestKey` hashes them together under a tag for that kind of answer; a licence request also includes the payment. This needs no wallet and no transaction.
- **Present criteria.** The holder's circuit recomputes the commitment from their secret and both witness scope fields, proves the leaf is in the current active tree, checks the window has not ended, and asserts the committed scope equals the asked scope exactly. It derives the request key from that same scope and records only the key, so the record cannot name a scope that was not checked. An answered request cannot be answered again.
- **Check.** The asker recomputes the key from the request it kept and looks for it in `acceptedRequests`. A donor who swaps in another scope creates a different key: the asker's request stays unanswered and is not used up. The counters tally every accepted answer, including answers to questions nobody asked.
- **Out of scope.** The presentation rejects and consumes nothing — the same request can still be answered by a donor whose consent covers it.
- **Licence.** As present-criteria, plus a positive disclosed payment amount; the licence (purpose, scope class, payment) is stored on the ledger under its request key. Because the key includes the terms, nobody can take the buyer's key first with other terms.
- **Present audit.** The auditor's shape of the same presentation: a yes/no on the asked scope, under its own tag and tallied separately in `auditCount`.
- **Withdraw.** Donor only, at any time and without the issuer. `withdraw` takes no arguments: the circuit recomputes the commitment from the donor's secret and scope, so only someone who knows both can end it, and it removes the leaf just as a revocation does. The commitment, the timing and the fact that the donor ended it are public; the secret and scope are not.
- **Revoke / expiry.** After revocation, withdrawal or past the window's end, presentations and licences fail. Licences recorded before revocation stay recorded — see the honesty boundary above.

### For a donor and an issuer

[`src/donor-credential.mjs`](src/donor-credential.mjs) covers the grant:

```js
// Donor, on their own device. Keep and back up `secret`; send only `donorKey`, and only to the issuer.
const { secret, donorKey } = createDonorCredential();
// Issuer: what to pass to grant(), with the last epoch.
const commitment = consentFor(donorKey, { purpose: 1, criteriaClass: 1 });
// Donor, afterwards: was exactly the agreed consent recorded, and until when? null means it was not.
grantedConsent(ledger(contractState), donorKey, { purpose: 1, criteriaClass: 1 });
```

Make a new credential for each consent. Anyone who has a donor key can test it against the public commitments and learn that donor's scope, so treat it as private between the donor and the issuer.

### For a buyer or auditor

[`src/asker-request.mjs`](src/asker-request.mjs) is the asker's half:

```js
const request = await createRequest("https://research.example", "criteria", { purpose: 1, criteriaClass: 1 }); // keep this; send a copy to the donor
// ...the donor answers with presentCriteria(askerId, purpose, criteriaClass, nonce, expiresAtEpoch).
// "audit" uses presentAudit with the same arguments; "licence" adds payment before the nonce.
isAnswered(ledger(contractState), request);
```

Make a new request for every donor, check the request you kept rather than anything the donor sends back, and read the state of the contract instance you trust: another instance may have a different issuer.

## Status

| Claim | Evidence in this slice |
| --- | --- |
| Scoped consent grant | Compiled local simulator. Only the issuer can grant; zero, duplicate and already-closed windows reject. |
| Donor-made secrets | Compiled local simulator. The issuer grants from the donor key alone. The key, the commitment or the issuer's own secret in place of the donor's secret is refused for answers, licences, audits and withdrawal, even with the real Merkle path. |
| In-scope criteria boolean | Compiled local simulator. A donor granted purpose 1 / class 1 answers that scope once per request; replay rejects. |
| Request binding | Compiled local simulator. A donor who reuses the asker's nonce with their own scope, or a licence with another payment, leaves the asker's request unanswered and still open. An answer of another kind or to another asker does not count. |
| Out-of-scope rejection | Compiled local simulator. Asking about purpose 2 or class 2 against a purpose 1 / class 1 consent rejects and leaves the request open. |
| Scope binding | Compiled local simulator. Presenting with any purpose or class other than the granted pair — wider or narrower — computes an ungranted commitment and rejects. |
| Licence recording | Compiled local simulator. A licence records its purpose, scope class and public payment under the buyer's request key, against a live in-scope consent; repeated requests and zero payments reject; out-of-scope licences record nothing. |
| Records / donor privacy | Compiled local simulator. The public ledger fields carry no records, dataset or donor, and checks and audits publish no scope; commitments, status records, licences (with their scope) and accepted request keys are public. |
| Auditor presentation | Compiled local simulator. One answer per request; the auditor cannot widen the question beyond the granted scope. |
| Expiry and revocation | Compiled local simulator. Presentations and licences fail past the window end and after revocation; a self-extended window fails the leaf-path check; other donors are unaffected; a licence recorded before revocation stays recorded. |
| Donor withdrawal | Compiled local simulator. A donor ends their own consent without the issuer; another secret or scope rejects. Answers, licences and audits then fail even with an old Merkle path, the same consent cannot be granted again, and earlier licences stay. A transcript test finds no secret or scope. |
| Three-role simulator UI | Browser simulator over the same compiled contract: issuer / donor / buyer–auditor panels, in-scope answer and replay rejection, out-of-scope rejection, an answer to a different question leaving the request open, licence recording and audit answer, donor withdrawal, exact attribution footer at desktop and mobile widths. Simulated ledger only — no proofs, no wallet, no network. |
| Proving, live run | The current contract was [verified on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01: every circuit ran, and the refusals held. Contract `1cd4ba40ad6e8c837a1b92ebb59549b3448347a04ade8adeffa560d2b0e010a5`. An earlier one, without request binding, donor withdrawal or donor keys, was verified there on 2026-11-29. |
| Delivery | Open. Off-chain delivery channels are separate later work, and the legal surface is the owner's call before any real-data use. |

Pattern references: [NightPass](../nightpass/) (the credential core this builds on), [Private Payroll Proof](../payroll/) (two-fact commitment sibling), [`research/nightward-feasibility.md`](../../research/nightward-feasibility.md) (GROK-30 — the design and honesty source for this slice).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
