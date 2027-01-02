# Private Payroll Proof

Show a landlord or lender that you earn enough, without showing how much. This folder holds two contracts and one page:

- **[A real payday](#a-real-payday)** on Midnight's Preview **testnet**: an employer pays a team in private test dollars, each person gets a sealed payslip for exactly what was paid, and can answer a landlord's question from it.
- **[The practice part](#the-practice-contract)**, a simulator in your browser, where you write your own payslip and try to fool the landlord.

Live: [midnight.kshot.tech/ideas/private-payroll/simulator/](https://midnight.kshot.tech/ideas/private-payroll/simulator/#real)

Test dollars have no value. Real money has never been in either contract, and nobody outside this project has audited them.

## A real payday

1. The employer gives the payroll a name and opens it. That deploys a contract that nobody can change, the employer included.
2. Everyone who gets paid opens the payroll's link, types their name and sends back a pay code. It holds their wallet's public keys and the public halves of two keys that stay in their browser.
3. The employer sets the amounts and approves once in their wallet. One transaction pays up to four people. A bigger team takes one approval for every four.
4. Each person sees their own payslips on the page, and the money in their wallet.
5. A landlord types a name, a minimum and a date, and sends that question as a link. They need no wallet.
6. The employee's page picks the fewest payslips that reach the minimum, up to six, and makes the proof. The link they send back shows the landlord one word.

All proofs are made in the browser. The wallet adds the money and the fee, and sends the transaction.

### What ties the payslip to the money

[`contract/payday.compact`](contract/payday.compact) has two circuits:

| Circuit | Who | What it does |
| --- | --- | --- |
| `pay` | The employer, for a date within the last fifteen minutes | Names a shielded coin of test dollars for the employee's wallet, and files a sealed payslip for the same amount. The network refuses the call unless a transaction with exactly that coin comes along. |
| `prove` | The employee | Shows that up to six payslips, each counted once, made out to this name and this person's key and not older than the date, add up to the minimum. Records one number that stands for the landlord's question. |

A payslip is a hash in a Merkle tree, so an answer doesn't show which ones were used. Next to it the contract keeps 128 bytes that only the employee's key opens (X25519 and AES-GCM), with the amount and a short line. That is how the page finds your payslips again.

The question is a hash of the name, the minimum, the date and a random number. The landlord's page works out the same hash and looks for it, so an answer to an easier question, or about somebody else, is a different number and doesn't count.

Whoever deploys a contract can write anything into its first record, a yes for a landlord included. So before the page trusts a payroll, it makes that first record again from the payroll's own name and key and compares every byte. A payroll that started with payslips or answers in it is turned away.

### What the network sees

| Public | Not public |
| --- | --- |
| The name the employer gave the payroll | Who was paid, and the amounts |
| How many payslips were filed, and when | Which wallet got which coin |
| That a question was answered, and when | The question, the name in it and the payslips behind the answer |

### What it does not do

- **It can't tell a real employer from a made-up one.** Anyone can open a payroll under any name and pay a friend, or themselves. The landlord's page says so and shows the payroll's address, to check with the employer.
- **It doesn't check who somebody is.** The name is the one the employee typed and the employer accepted. A landlord still has to compare it with an ID.
- **A landlord who keeps asking can narrow it down.** Every question is shown before you answer it.
- **Timing can give something away.** Somebody who knows your payday can guess which payslip count is yours in a small team.
- **The employer knows what they paid you.** They can't answer for you, because that takes a key that never leaves your browser.
- **Your keys are only in your browser.** If you clear its storage, the money is still in your wallet, but your old payslips can't be used. An employer who loses theirs has to open a new payroll.
- A payroll holds 1,024 payslips. It uses `transientHash`, which Midnight may change between versions of its proof system, so this isn't a record to keep for years.

### What was tried

- [A recorded run on Preview](RUNBOOK-LIVE-PREVIEW.md#latest-payday-run) on 2027-01-01: four people paid in one transaction, two payslips proved together, and nine attempts to cheat refused. Contract `0927b7f66ac2aa088418b36aff0164451694f662df7a32caefd58553b222d282`.
- The page with released wallets on Preview, the same day: 1AM 6.4.37 opened a payroll and paid two people with one approval, and Lace 2.5.3 answered a landlord's question from its payslip. Contract `d677887ff6a5dc282b0f94b2541978a6134ac93a78c43470782b9c4d5253aa62`. Two payments took about a minute and a half to prove in a slow browser.
- `npm test` runs the page's sender with real proofs against the ledger's own code. `npm run test:browser` plays a payday in three browsers.

The test dollars are [Escrow's](../escrow/README.md#test-dollars). The page gives out 10,000 at a time, free.

## The practice contract

Payroll Proof answers the questions a lender, landlord or benefits verifier actually needs — *is this person employed at a salary above our threshold? have they been there at least this long?* — without revealing the exact pay. An employer or payroll provider (the issuer) attests two facts once — annual salary and tenure in months — and both are bound into a single credential commitment; the holder later answers a verifier's request by proving in a compiled Compact circuit that the fact it asked about meets the threshold it asked for. An answer to a lower threshold, about the other fact, or to another verifier does not count. Both facts are witnesses: neither is ever a circuit argument and neither lands on the ledger. What is public is that a request was met, and whether it was about salary or tenure.

The local simulator uses the Compact runtime against a simulated ledger. This contract also completed a [run on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01, with real proofs and made-up people. The simulator generates no proofs, connects to no wallet or network, and checks no real-world payroll record: the issuer's attestation is the trust anchor, and this slice does not verify the issuer's own records. The practice page below runs the same contract in the browser.

Design base: the NightPass credential pattern (CLAUDE-NP-1 — commitment, Merkle-leaf expiry binding, revocation, fresh-challenge presentation) with two attested facts in one commitment, generalising the single-attribute threshold shape of the Eligibility widget (CLAUDE-ELIG-1), including its request binding. Background: the [feasibility brief](../../research/payroll-proof-feasibility.md). Salary figures in the tests are whole currency units per year, by simulator convention only.

## Run locally

Use Node.js 24 and the [Compact toolchain installer](https://docs.midnight.network/getting-started/installation). From the repository root:

```sh
cd apps/payroll
compact update 0.36.1
npm ci
npm run compile
npm run keys
npm test
```

The compiler uses language **0.28.0** and the simulator pins Compact runtime **0.21.0**. The compile step generates circuit keys in the ignored `managed/` directories. `npm run keys` then makes the proving files that a real payday and its tests need, in the ignored `public/keys/`.

## The practice page

`index.html` runs the same compiled contract in the browser against a simulated ledger. You set a yearly pay and a time in the job on your own payslip, and a minimum on the landlord's letter. A made-up employer issues the credential, the landlord's request is made, and your answer goes into a window envelope that shows "Yes" or nothing. Below it, a ruler marks what a landlord could work out from the answers so far.

**Try to fool the landlord** runs six cheats, each on a fresh copy of the contract with Alice (85000, 30 months) or Bob (42000, 8 months): a higher salary, an easier question, the employer answering as Alice with everything it holds, a revoked payslip, one answer used twice and an expired payslip. The facts and secrets stay in the tab's memory and never land on the simulated ledger. This part generates no proofs, connects to no wallet or network, and checks no real-world payroll record.

```sh
cd apps/payroll
npm run compile
npm run build
npm run test:browser
```

## How the proof works in this slice

- **Make a holder key.** The holder makes a random secret on their own device and sends the issuer only `holderKey(secret)`, a one-way hash. See [For a holder and an issuer](#for-a-holder-and-an-issuer).
- **Issue.** Issuer only. The issuer computes the credential commitment from the holder's key plus the attested salary and tenure (all stay off-ledger; only the commitment is issued) plus an expiry epoch, bound into the Merkle leaf exactly as in NightPass — the holder cannot extend it.
- **Ask.** The verifier makes a request from the fact it cares about, its web address, its threshold and a random nonce, and keeps it. `salaryRequestKey` or `tenureRequestKey` hashes them together under a tag for that fact. This needs no wallet and no transaction.
- **Present compensation / tenure.** The holder's circuit recomputes the commitment from their secret and both witness facts, proves the leaf is in the current active tree, checks the credential has not expired, and asserts `salary >= threshold` (or `tenureMonths >= threshold`). It derives the request key from that same threshold and records only the key, so the record cannot name a threshold or a fact that was not checked. Each presentation recomputes the full commitment from both witnesses, so the un-asked fact stays private too. An answered request cannot be answered again; `acceptedCount` tallies every accepted answer, including answers to questions no verifier asked.
- **Check.** The verifier recomputes the key from the request it kept and looks for it in `acceptedRequests`. A holder who swaps in a lower threshold, the other fact or another verifier creates a different key: the verifier's request stays unanswered and is not used up. Asking about both facts takes two requests.
- **Below threshold.** The presentation rejects and consumes nothing — the same request can still be answered by a holder who meets the threshold.
- **Revoke / expiry.** Payroll facts go stale: the issuer bounds staleness with short-lived credentials, and revokes when employment ends — after revocation, presentations fail. Presentations also fail once the epoch passes the credential's expiry. The epoch is a contract counter that only the issuer advances, not a clock. A commitment can be issued only once, so a refresh needs a new holder secret or new facts, and the old credential stays valid until its expiry unless the issuer revokes it.

### For a holder and an issuer

[`src/holder-credential.mjs`](src/holder-credential.mjs) covers issuing:

```js
// Holder, on their own device. Keep and back up `secret`; send only `holderKey`, and only to the issuer.
const { secret, holderKey } = createHolderCredential();
// Issuer: what to pass to issue(), with the last epoch.
const commitment = credentialFor(holderKey, { salary: 85000, tenureMonths: 30 });
// Holder, afterwards: were exactly these facts recorded, and until when? null means they were not.
issuedCredential(ledger(contractState), holderKey, { salary: 85000, tenureMonths: 30 });
```

Make a new credential for each issuer. Anyone who has a holder key can test guesses against the public commitments and learn that person's salary and tenure, so treat it as private between the holder and the issuer.

### For a verifier

[`src/verifier-request.mjs`](src/verifier-request.mjs) is the verifier's half:

```js
const request = await createRequest("https://lender.example", "salary", 50000); // keep this; send a copy to the holder
// ...the holder answers with presentCompensation(verifierId, threshold, nonce, expiresAtEpoch),
// or presentTenure(...) with the same arguments when the request is about "tenure"
isAnswered(ledger(contractState), request);
```

Make a new request for every person, check the request you kept rather than anything the holder sends back, and read the state of the contract instance you trust: another instance may have a different issuer. Salary has no currency on the ledger, so agree the currency and pay period with the issuer first.

## Honesty boundaries

- **Holder-mediated disclosure only.** There is no passive employer feed and no viewing key: the holder must be present and answer each request themselves. A verifier cannot query this contract about a person who is not there.
- **The boolean is the whole answer.** The verifier learns that the threshold was met for its request — not the salary, not the tenure, and not whether the same holder answered another verifier's request. That holds per request: a verifier that asks one person for 50000, then 60000, then 70000 can narrow the salary, so a holder's app must always show the minimum.
- **The issuer is not hidden.** The ledger holds only the issuer's key digest, but the contract address belongs to one issuer. A contract run by a single employer points to that employer; one run by a payroll provider points only to the provider.
- **An answer is not a login.** In this contract, unlike in a real payday, names play no part. It shows that someone eligible answered the request, not that it was the person in front of the verifier. An eligible friend could answer for them. Tying the answer to one person is not built.
- **The request key hides the question, not its kind or timing.** The circuit discloses only the key, and the test reads each call's public transcript to check that the verifier, threshold and nonce are absent. Which circuit was called is public, so an observer can tell a salary answer from a tenure one. This has not been checked on a network.
- **The issuer cannot pose as the holder, but still knows them.** Holders make their own secret, so an employer cannot answer for an employee with what it was sent. It does know the salary, the tenure and which commitment belongs to whom, and it can still issue a credential to anyone, itself included. A holder who loses the secret needs a new credential. In a real deployment this depends on the holder's own device or software making the secret, not the employer's; the browser demo creates both sides in one tab.
- **Attestation is not verification.** A proof shows the issuer *attested* the fact and that the attested value meets the threshold. It does not show the underlying payroll record was honest — whether the issuer's records are accurate is the issuer's off-chain responsibility and is not claimed here.
- **Who can honestly issue.** An employer or payroll provider can attest facts from its own records; a bank could attest deposit regularity, which is a different fact. This slice does not pick an issuer for any real deployment — that is a product decision, covered in the [feasibility brief](../../research/payroll-proof-feasibility.md).
- **The practice part is a simulator.** It generates no proofs, connects no wallet and submits nothing. Preview and Preprod are testnets wherever a later live slice names them.

## Evidence

| Case | Evidence level and result |
| --- | --- |
| Salary threshold boolean | Compiled local simulator. A holder attested 85000 meets a threshold of 50000 and the request is accepted once; answering it again rejects. A holder attested 42000 rejects against 50000 and the request stays open. |
| Tenure threshold boolean | Compiled local simulator. A holder attested 30 months meets a 24-month threshold; a holder attested 8 months rejects against 24 and meets 6. |
| Request binding | Compiled local simulator. A holder attested 42000 / 8 months who answers the verifier's nonce at a lower salary, or with tenure instead, leaves the verifier's request for 50000 unanswered and still open to an eligible holder. An answer made out to another verifier does not count. |
| Holder-made secrets | Compiled local simulator. The issuer issues from the holder key alone. The key, the commitment or the issuer's own secret in place of the holder's secret is refused for both questions, even with the real Merkle path. |
| Fact binding | Compiled local simulator. Presenting with any salary or tenure other than the attested pair — higher or lower — computes an unissued commitment and rejects. |
| Fact privacy | Compiled local simulator. The public ledger fields carry no salary or tenure value after issue and presentation; only commitments, status records and accepted request keys are public. |
| Expiry and revocation | Compiled local simulator. Presentation fails past the expiry epoch and after revocation; a self-extended expiry fails the leaf-path check; other holders are unaffected. |
| Three-role simulator UI | Browser simulator over the same compiled contract: issuer / holder / verifier panels, salary and tenure thresholds met and unmet, a lowered minimum, an answer about the other fact, replay rejection, revocation and expiry paths, exact attribution footer at desktop and mobile widths. |
| Proving, live run | The current contract was [verified on Preview (testnet)](RUNBOOK-LIVE-PREVIEW.md#latest-run) on 2027-01-01: every circuit ran, and the refusals held. Contract `ded08e3a85444350979ec2ad233270604a7c9eb31892e5b7032f84173536c5c1`. An earlier one, without request binding or holder keys, was verified there on 2026-11-30. |

Pattern references: [NightAttest](../nightattest/) (the credential core this generalises), [NightPass](../nightpass/) (CLAUDE-NP-1), [Eligibility widget](../eligibility/) (CLAUDE-ELIG-1), [Compact pattern outline](../../research/compact-patterns-outline.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
