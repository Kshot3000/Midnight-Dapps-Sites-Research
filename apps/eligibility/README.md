# Eligibility-Without-KYC

Eligibility answers the one question a relying site actually needs — *does this visitor meet our threshold?* — without collecting the underlying fact. An issuer attests a numeric attribute once (age, licence class, residency score) and it is bound into a credential commitment; the holder later answers the site's request by proving in a compiled Compact circuit that the attested attribute meets the threshold the site asked for. An answer to a lower threshold, or to another site, does not count. The attribute is a witness: it is never a circuit argument and never lands on the ledger. The only disclosed fact is the comparison result.

The local simulator uses the Compact runtime against a simulated ledger. The contract as it is now also completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01, with real proofs and made-up people. The simulator generates no proofs, connects to no wallet or network, and checks no real-world identity: the issuer's attestation is the trust anchor, and this slice does not verify the issuer's own process. The three-role simulator UI below runs the same contract in the browser. Under it, [the page also works for real](#for-real-on-preview) on Midnight's Preview test network. A widget that other sites can embed is later work.

Design base: the NightPass credential pattern (CLAUDE-NP-1 — commitment, Merkle-leaf expiry binding, revocation, fresh-challenge presentation) narrowed to a single threshold question. Background: the [feasibility brief](../../research/eligibility-widget-feasibility.md) and the [binding design brief](../../research/eligibility-binding-model.md), whose in-circuit option (C1) this contract implements.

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

`index.html` runs the same compiled contract in the browser against a simulated ledger, with the three roles as separate panels — **Issuer** (issue Alice's and Bob's credentials, revoke, advance the epoch, and try to answer as Alice with everything the issuer holds), **Holder** (answer the site's request, or try to cheat by lowering the minimum) and **Relying site** (pick a minimum, make a request and see whether it was answered). Each circuit call carries only that role's secrets, the way separate wallets would in a real deployment. The browser session uses a fixed simulated setup (Alice attested 30, Bob attested 19, credentials valid through epoch 3) so the panels can share one widget flow; the attributes and secrets stay in the tab's memory and never land on the simulated ledger — only commitments, status records and accepted request keys are public there. It generates no proofs, connects to no wallet or network, and checks no real-world identity.

```sh
cd apps/eligibility
npm run compile
npm run keys
npm run build
npm run test:browser
```

## For real, on Preview

Under the simulator, the page asks a question on a contract that is open on Midnight's Preview testnet ([`data/open-contract.json`](data/open-contract.json)). You pick a limit and borrow one of eight practice cards. Your browser makes the proof, your Midnight wallet pays the test fee and sends it, and the sign on the page lights up once the contract has recorded the answer. The wallet gets a finished transaction. It never gets the card or its age. A card that is too young is turned down before anything is sent.

The question can also go to a friend as a link. It holds the limit and the question's random number, which is what a site would hand its visitor. Your page watches the contract and lights up when they answer.

- **Borrowed cards are public.** Their secrets come from a number in `data/open-contract.json`, so that everybody can use one. A card can answer as many questions as you like, and the contract records only the question's key, so even with the secrets nobody can tell which card answered. Your own card would have a secret that only you know ([For a holder and an issuer](#for-a-holder-and-an-issuer)).
- **The transaction itself is public.** Its time is, and so is whatever your wallet shows when it pays a fee.
- **The proof** has 12,123 rows, so it fits 2^14. It was 25,203 rows and 2^15 until the hashes took their fields directly, which halved the work for the browser. `npm run keys` makes the 9 MB of files it needs.
- [`scripts/testnet/open-eligibility.mjs`](../../scripts/testnet/open-eligibility.mjs) deployed the contract and issued the cards. The issuer's secret is not in this repository.

On 2027-01-01 the Chrome release of 1AM (6.4.37), holding nothing, answered from the page in 54 seconds: 35 for the proof on four processor cores, the rest for the approval and the network. Then it asked a new question, and the Chrome release of Lace (2.5.3) answered that one from the link in another browser, in 60 seconds. The first page lit up by itself. 1AM paid its own test fee, and Lace paid from its test DUST.

## How the check works in this slice

- **Make a holder key.** The holder makes a random secret on their own device and sends the issuer only `holderKey(secret)`, a one-way hash. See [For a holder and an issuer](#for-a-holder-and-an-issuer).
- **Issue.** Issuer only. The issuer computes the credential commitment from the holder's key and the attested attribute (both stay off-ledger; only the commitment is issued) plus an expiry epoch, bound into the Merkle leaf exactly as in NightPass — the holder cannot extend it.
- **Ask.** The relying site makes a request from its web address, its threshold and a random nonce, and keeps it. `requestKey` hashes the three together. This needs no wallet and no transaction.
- **Present.** The holder's circuit recomputes the commitment from their secret and their witness attribute, proves the leaf is in the current active tree, checks the credential has not expired, and asserts `attribute >= threshold`. It derives the request key from that same threshold and records only the key, so the record cannot name a threshold that was not checked. An answered request cannot be answered again; `acceptedCount` tallies every accepted answer, including answers to questions no site asked.
- **Check.** The site recomputes the key from the request it kept and looks for it in `acceptedRequests`. A holder who swaps in a lower threshold, or another site, creates a different key: the site's request stays unanswered and is not used up.
- **Below threshold.** The presentation rejects and consumes nothing — the same request can still be answered by a holder who meets the threshold.
- **Revoke / expiry.** The issuer can revoke (the leaf leaves the active tree) and presentations fail once the epoch passes the credential's expiry. The epoch is a contract counter that only the issuer advances, not a clock. A revoked commitment cannot be issued again; re-attesting that holder needs a new holder secret. An attested attribute is only as fresh as its expiry; issuers bound staleness by issuing short-lived credentials.

### For a holder and an issuer

[`src/holder-credential.mjs`](src/holder-credential.mjs) covers issuing:

```js
// Holder, on their own device. Keep and back up `secret`; send only `holderKey`, and only to the issuer.
const { secret, holderKey } = createHolderCredential();
// Issuer: what to pass to issue(), with the last epoch.
const commitment = credentialFor(holderKey, 30);
// Holder, afterwards: was exactly this attribute recorded, and until when? null means it was not.
issuedCredential(ledger(contractState), holderKey, 30);
```

Make a new credential for each issuer. Anyone who has a holder key can test it against the public commitments and learn that holder's attribute, so treat it as private between the holder and the issuer.

### For a relying site

[`src/site-request.mjs`](src/site-request.mjs) is the site's half:

```js
const request = await createRequest("https://shop.example", 21); // keep this; send a copy to the visitor
// ...the visitor answers with presentEligibility(siteId, threshold, nonce, expiresAtEpoch)
isAnswered(ledger(contractState), request);
```

Make a new request for every visitor, check the request you kept rather than anything the visitor sends back, and read the state of the contract instance you trust: another instance may have a different issuer.

## Honesty boundaries

- **Holder-mediated disclosure only.** There is no passive viewing key and no silent background check: the holder must be present and answer each request themselves. A site cannot query this contract about a person who is not there.
- **The boolean is the whole answer.** The site learns that the threshold was met for its request — not the attribute, not the holder's identity, not whether the same holder answered another site's request. That holds per request: a site that asks one person for 18, then 19, then 20 can narrow the attribute, so a holder's app must always show the minimum.
- **An answer is not a login.** It shows that someone eligible answered the request, not that it was the visitor in front of the site. An eligible friend could answer for them. Tying the answer to one visitor is not built.
- **The request key hides the question, not the timing.** The circuit discloses only the key, and the test reads the call's public transcript to check that the site, threshold and nonce are absent. This has not been checked on a network.
- **The issuer cannot pose as the holder, but still knows them.** Holders make their own secret, so the issuer cannot answer for them with what it was sent. The issuer does know the attribute and which commitment belongs to which holder, and it can still issue a credential to anyone, itself included. A holder who loses the secret needs a new credential. In a real deployment this depends on the holder's own device or software making the secret; the browser demo creates both sides in one tab.
- **Attestation is not verification.** The contract proves the attribute the *issuer attested* meets the threshold. Whether the issuer checked a real document is the issuer's off-chain process and is not claimed here.
- **The three-role part is a simulator.** It generates no proofs, connects no wallet and submits nothing. Only the part called "Now do it on Midnight" does. Preview and Preprod are testnets wherever a later live slice names them.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Threshold boolean | Compiled local simulator. A holder attested 30 meets a threshold of 21 and the request is accepted once; answering it again rejects. A holder attested 19 rejects against 21 and the request stays open. |
| Request binding | Compiled local simulator. A holder attested 19 who answers the site's nonce at 19 or 1 leaves the site's request for 21 unanswered and still open to an eligible holder. An answer made out to another site does not count. |
| Holder-made secrets | Compiled local simulator. The issuer issues from the holder key alone. The key, the commitment or the issuer's own secret in place of the holder's secret is refused, even with the real Merkle path. |
| Attribute binding | Compiled local simulator. Presenting with any attribute other than the attested one — higher or lower — computes an unissued commitment and rejects. |
| Attribute privacy | Compiled local simulator. The public ledger fields carry no attribute value after issue and presentation; only commitments, status records and accepted request keys are public. |
| Expiry and revocation | Compiled local simulator. Presentation fails past the expiry epoch and after revocation; a self-extended expiry fails the leaf-path check; other holders are unaffected. |
| Three-role simulator UI | Browser simulator over the same compiled contract: issuer / holder / relying-site panels, threshold met and unmet, a lowered minimum, replay rejection, revocation and expiry paths, exact attribution footer at desktop and mobile widths. |
| Proving, live run | The current contract was [verified on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01: every circuit ran, and the refusals held. Contract `0c2c95bf38759f7c6089dd31aaf8d54ec850b8a46ca6d75980338ced804fcda4`. An earlier one, without request binding or holder keys, was verified there on 2026-11-29. |

Pattern references: [NightAttest](../nightattest/) (the credential core this generalises), [NightPass](../nightpass/) (CLAUDE-NP-1), [Compact pattern outline](../../research/compact-patterns-outline.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
