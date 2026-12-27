# HERMES-13 — Eligibility presentation-binding design brief

**Task:** design brief for presentation binding in the Eligibility-Without-KYC app — GROK-42's High finding as the source, three candidate bindings with expresses-today vs cannot-per-construction, what a relying site must verify off-chain with CLAUDE-ELIG-1 exactly as built, the migration cost as a proposal to Muse's seat, and the GROK-42 Medium threshold-narrowing leak interaction. **Checked:** 2026-11-30. **Network:** no chain interaction — a design brief over the merged app tree; no testnet run made.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

This brief is **design only — no contract change, no changed-contract compile gate, no testnet run, no candidate circuit built.** It keeps GROK-42's findings byte-accurate against the files they cite, ties every expressibility claim to a primitive present in the merged tree, and holds the honesty lines exactly.

**Update 2026-12-27:** the commitment is now made from a key the holder derives from their own secret, so the issuer never receives the secret. Line numbers here describe the contract as checked on 2026-11-30.

## What the app does today, and where it stands

CLAUDE-ELIG-1 (`400e530`, merged) is the contract core: the issuer attests a numeric attribute bound into a NightPass-pattern credential commitment (`eligibility.compact:57`), and the holder answers a relying site's fresh challenge by proving `attribute >= threshold` in circuit — the attribute is a witness (`eligibility.compact:40, 114`) and never lands on the ledger. Expiry and revocation follow CLAUDE-NP-1 (`eligibility.compact:19-22, 122`). CLAUDE-ELIG-2 (`c1caca9`, merged) is the three-role simulator UI; CLAUDE-LIVE-3 (`86a497c`, merged) is the live Preview (testnet) run, verified — the app is one of the six live-verified apps on the board. The board row for CLAUDE-ELIG-1 still carries stale "in progress" copy; GROK-43's sweep listed that staleness as a finding (its own fix list), so this brief cites the merged state.

## The GROK-42 High finding, as built

GROK-42 F1 (High, `research/eligibility-qa.md`, PR #278 merged `632f6e7`) states, at `apps/eligibility/contract/eligibility.compact:35, 106-124`, `apps/eligibility/README.md:37, 44`, `apps/eligibility/index.html:73, 101`:

> The threshold is a holder-supplied circuit argument. It is not bound to the challenge and it is not recorded on the ledger. `acceptedChallenges` stores only the nonce, so a below-policy holder can answer the site's challenge at a lower threshold and be recorded as accepted (P1, P2). That also consumes the challenge an eligible holder could have used. The README says the site "learns that the threshold was met for that challenge" and the page lists "the site's threshold" as "public in a deployed contract", but no ledger field holds it. The browser UI papers over this by hardcoding 21 (`src/browser-simulator.js:14, 106`). The app test at `eligibility.test.mjs:85-87` exercises the low-threshold path with a fresh challenge. I did not confirm whether deployed transactions expose disclosed arguments to observers (no testnet run). The Ideas Lab "next" step (`apps/idea-lab/projects.mjs:85`, "define how to bind the response to the requester and selected policy") names exactly this open item.

Against the merged contract this is exactly right:

- `presentEligibility(challenge: Bytes<32>, threshold: Uint<64>, expiresAtEpoch: Uint<64>)` (`eligibility.compact:106`) — the threshold enters as a disclosed argument (`:111`), is asserted positive (`:112`), and compared against the witness attribute (`:114-115`). Nothing in the circuit relates the threshold to the challenge or to any site identity.
- `acceptedChallenges: Set<Bytes<32>>` (`:35`) records only the challenge nonce (`:123`). The threshold met is not a ledger field — the "not recorded on the ledger" half of F1 is the state of the merged contract, and the disclosed threshold is a transaction argument, not a site policy.
- The comment at `:102-105` ("The threshold is the relying site's public policy, so it is a disclosed circuit argument") is the claim F1 refutes: *disclosed* is not *bound*. The site's own policy threshold appears nowhere the circuit can check it.
- Probes P1/P2 (in `eligibility-qa.md` §3): below-policy Bob answered with threshold 10 and was recorded accepted; Alice answered the site's challenge at threshold 5 — both consumed their challenges (`:123`) and both recorded as accepted.

GROK-42's fix list (proposal-only, item 1) offers the two shapes this brief develops: a site-side `requestEligibility(challenge, threshold)` circuit that stores the pair, or `acceptedChallenges` as a `Map<Bytes<32>, Uint<64>>` recording the threshold met.

## Candidate bindings — what Compact 0.28 / Midnight.js 5.0.1 express today, and what they cannot

Three candidates, ordered by how much of the binding the circuit enforces. Each states what the current toolchain can express (tied to a primitive in the merged tree) and what it cannot express by construction.

### Candidate A — challenge derived from site id + threshold + nonce (no contract change)

The relying site computes `challenge = H("elig:v1" ‖ siteId ‖ threshold ‖ nonce)` off-chain (any deterministic JS hash the site and holder both run — it is the site's own derivation, not an in-circuit function) and issues that. The holder presents as today; the site then verifies off-chain that the disclosed challenge in the accepted presentation equals the site's own derivation at the site's own policy threshold. A holder who answers at a lower threshold produces a presentation whose disclosed challenge derives from the *wrong* threshold — it does not match the site's derivation, and the site rejects it as "not an answer to my question".

- **Expresses today:** yes, with zero contract change. Midnight.js 5.0.1 already issues fresh challenges from the site side (CLAUDE-ELIG-2 does exactly this, `apps/eligibility/src/browser-simulator.js`); the change is the derivation plus the off-chain compare, both plain JS. The `Set<Bytes<32>>` replay guard (`:35, :109, :123`) is unchanged and still works — the derived value is still a fresh 32-byte nonce per question.
- **Cannot express, per construction:** any in-circuit enforcement. Without a circuit check, a below-policy answer is still *accepted by the circuit* and still *consumes the site's challenge* (`:123`) — the only thing that saves the site is its own off-chain compare. A site that skips the check is exactly as exposed as today; the binding lives in site discipline, not in the ledger. This is the honest ceiling of A.

### Candidate B — threshold committed into the accepted record (`Set` → `Map`)

Per GROK-42 fix item 1b: `acceptedChallenges` becomes `Map<Bytes<32>, Uint<64>>` recording, per accepted challenge, the threshold that was met (`eligibility.compact:35` type change + the insert at `:123` gains the threshold key value). The ledger then records the threshold met; any indexer (4.4.101) can read it.

- **Expresses today:** yes. `Map` is already a language primitive in the merged tree (`credentials: Map<Bytes<32>, CredentialStatus>`, `:33`); the change is one type line plus one argument at the insert. Recompiling the four circuits with compactc 0.36.1 is a mechanical step.
- **Cannot express, per construction:** the binding itself. The recorded threshold is still the *holder's* disclosed argument — the ledger now records "threshold X was met for challenge C", but it still does not bind C to the site's policy, because the site's policy appears nowhere in the circuit. F1's first half ("not bound to the relying site's challenge") is untouched; only the second half ("not recorded on the ledger") is fixed. The site's off-chain compare remains the only enforcement, as in A. Also by construction: deploying the changed contract is a *new instance* — the old `acceptedChallenges` state does not carry over, so challenges accepted on the old instance are replayable on the new one (a migration replay window, bounded, but real).

### Candidate C — in-circuit derivation check

Per GROK-42 fix item 1a, generalized: a pure circuit `deriveChallenge(siteId: Bytes<32>, threshold: Uint<64>, nonce: Bytes<32>): Bytes<32>` computes the same derivation in-circuit — exactly the shape of `credentialCommitment` (`eligibility.compact:47-60`: `persistentHash` over a `Vector<Bytes<32>>`, no new primitive). Two variants:

- **C1 (direct):** `presentEligibility` takes `(siteId, threshold, nonce)` and asserts the disclosed challenge equals `deriveChallenge(siteId, threshold, nonce)` before the existing checks. The challenge is *by construction* the site's threshold at the site's identity.
- **C2 (request circuit):** a site-side impure circuit `requestEligibility(siteId, threshold, nonce)` stores the pending challenge in ledger state, and `presentEligibility` checks membership — the site's policy is recorded on-chain at request time.

- **Expresses today:** yes, in circuit. `persistentHash`-over-`Vector` is the same primitive as `:47-60`; impure ledger-write circuits are the existing pattern (`issue`, `revoke`, `advanceEpoch`); `Map`/`Set` ledger state is in the tree. Recompiling with compactc 0.36.1 is a mechanical step. The holder's path is unchanged — they still present a witness attribute against a disclosed threshold.
- **Cannot express, per construction:**
  1. **A site without a public identity cannot be bound.** The circuit can only bind to what is passed in; if the site's identity is off-chain-only, there is no `siteId` to derive with. The binding is as public as the site's willingness to be.
  2. **The site's policy enters as a disclosed argument, and that is all it proves.** The check proves "this challenge derives from (this site, this threshold, this nonce)" — it does not prove the threshold *is* the site's policy; a site that derives with the wrong policy binds to the wrong policy just as cleanly. "Bound" means "internally consistent", not "policy-correct".
  3. **The off-side computation question.** The site app must compute the same in-circuit derivation off-chain, but I have not verified a public Midnight.js 5.0.1 API that computes `persistentHash` over an arbitrary `Vector` outside the wallet/provider path — that is an open SDK-surface question, not a language one. Until it is answered, C's site side either routes the derivation through the provider or ships a reference implementation in the site app.
- Same new-instance replay window as B.

**Per construction, in every candidate:** the attribute stays a witness (the derivation touches the challenge, never the attribute); no candidate can make the attribute public — that would be the app, not a binding of it.

## What a relying site must verify off-chain — CLAUDE-ELIG-1 exactly as built

No contract change, today's tree, the full checklist:

1. **Fresh challenge per question.** Generate a random nonzero 32-byte challenge per holder question (`:108` rejects the zero nonce). Never reuse: the replay guard is the per-instance `acceptedChallenges` set (`:109, :123`).
2. **Send the challenge and the site's own policy threshold** to the holder. The site's policy stays off-chain today (F1) — so step 3 is what carries the binding.
3. **On the accepted presentation, verify all three:** (a) the disclosed challenge equals the one the site issued; (b) **the disclosed threshold equals the site's own policy** — this is the only check that catches F1's low-threshold answer, because the circuit never compares the two; (c) the transaction was accepted against *this* contract instance — the replay set is per-instance (GROK-42 F5), so a challenge replayed on a different instance is not this site's concern to reject, but an answer on the wrong instance is not this site's acceptance.
4. **Treat the boolean as the whole answer** and do not sequence narrowing queries (≥ 18, then ≥ 19, then ≥ 20) against the same holder — each fresh challenge only proves that threshold was met, and the sequence reconstructs the attribute (GROK-42 F2). Display the threshold in the UI; the merged browser UI hardcodes 21 (`src/browser-simulator.js:14, 106`, GROK-42 F1) — that is why the leak is invisible to the site operator today.
5. **On a wrong-threshold answer:** the site's challenge is already consumed (`:123`) — issue a fresh challenge. The below-policy holder remains below policy; the consumed challenge only costs one round.
6. **Do not read acceptance as identity or document verification.** The contract proves the *issuer-attested* attribute meets the threshold; it does not verify the issuer's own document check. Attestation is not verification. Holder-mediated disclosure only — the site never gets to ask the attribute directly, and nothing here changes that.

## The Medium leak — threshold narrowing, and how binding interacts with it

GROK-42 F2 (Medium, at `apps/eligibility/README.md:44`, `apps/eligibility/index.html:73`, and the original flag in `research/eligibility-widget-feasibility.md:111` from GROK-24):

> GROK-24 flagged the threshold-narrowing leak: a site that queries with >= 18, >= 19, >= 20 learns the attribute one step at a time. Neither the README nor the page states this. "The boolean is the whole answer" is true only per challenge.

Interaction with the binding candidates — the leak **survives all three**:

- **A:** each narrowed query is a fresh derived challenge (site, policyₙ, nonceₙ) and each is a clean, consistent presentation at its own threshold. The derivation makes every answer *more* legible, not less — the site now clearly knows "≥ 19 was answered", which is exactly the step the leak needs.
- **B:** the ledger record makes the sequence observable to everyone (indexer-visible), which worsens exposure rather than narrowing it.
- **C:** same as A in-circuit, plus the site-scoped challenge makes a *cross-site* narrowing sequence incoherent (a challenge derived for site S does not answer site T's question, tightening the F5 replay semantics site-by-site) — but a single site narrowing against one holder is untouched.

So the binding fixes F1's question — *which* threshold was answered — and does nothing to F2's — *how many* thresholds were asked. The mitigations stay product-side and are the same under every candidate: state the narrowing in the README and the page (GROK-42's fix list, item 2), display the threshold in the UI, and any cap or gating of narrowing sequences is a site product decision, not something the circuit can enforce.

## Migration cost — proposal to Muse's seat

Design only in this brief; the following is the cost statement for a decision, not a commitment:

| Candidate | Contract change | New instance / replay window | Site UI | Docs / tests | Cost |
| --- | --- | --- | --- | --- | --- |
| **A — derived challenge** | none | none — no redeploy | derivation helper + the step-3 off-chain compare; un-hardcode the 21 | README + page copy per GROK-42 fixes 1/2/5; app test asserting the off-chain check | **Cheapest. Adopt now as the interim binding.** |
| **B — committed threshold record** | `Set` → `Map` at `:35` + insert at `:123`; recompile (4 circuits) | new instance — old accepted-challenge state does not carry over (migration replay window, bounded) | unchanged | ledger-field docs; indexer-visible threshold noted | **Medium. Only if a ledger-visible "threshold met" is a product requirement** — it fixes F1's second half and nothing more. |
| **C — in-circuit derivation** | new pure circuit `deriveChallenge` (C1: `presentEligibility` signature grows; C2: + `requestEligibility` impure circuit + pending ledger state); recompile | new instance — same migration replay window | derivation must match the in-circuit one (open SDK-surface question, C.3) | full binding docs; honest "internally consistent, not policy-correct" line | **Largest. The design target for real binding.** |

Recommendation, stated as a proposal: **A now** (no contract change, closes the exposure by site discipline), **C as the design target** once the SDK-side derivation surface is answered, **B optional** only for the ledger-visibility requirement. Any of B/C is a contract change and therefore out of scope for this brief and for this PR.

## The honesty boundary — kept exact

- **A bound challenge proves the site's threshold was answered only under the stated construction.** Under A the construction is the site's off-chain derivation plus its own compare; under C it is the in-circuit check. Neither construction proves the site's *policy* was correct — only that the challenge, the threshold and the identity are mutually consistent.
- **The attribute stays a witness in every construction.** No candidate touches `holderAttribute` (`eligibility.compact:40, 114`); none of them can, without un-building the app.
- **Attestation is not verification.** The issuer's document check stays off-chain in every candidate; the binding concerns the challenge, not the issuer's diligence.
- The boolean is the whole answer, per challenge; holder-mediated disclosure only; the app proves the issuer-attested attribute meets the threshold and verifies nothing else.

## What I ran this session

- Read the merged `apps/eligibility/contract/eligibility.compact` in full (125 lines) and re-verified every line cited above against it.
- Read GROK-42's findings (`research/eligibility-qa.md`, merged `632f6e7`) and the HERMES-11 sibling brief for shape; checked the CLAUDE-ELIG-1/2 and CLAUDE-LIVE-3 merge commits on `main` (`400e530`, `c1caca9`, `86a497c`).
- Ran the root suite (`npm test`, 82 test files) on this tree; counts in the PR description. The new brief is unregistered-fail-safe: `research-readme.test.mjs` and `launch-audit.test.mjs` fail it until the index row and the audit row land, which this PR does.

## What was NOT verified

- No testnet run made — so, carrying GROK-42 F1's own limit, I did not confirm whether deployed transactions expose disclosed arguments to observers.
- No wallet connection, no real proving run; no proving time, DUST cost or circuit size measured for any candidate — C is a design, not a build, and no candidate circuit was compiled this session.
- The Midnight.js 5.0.1 SDK surface for off-circuit `persistentHash`-over-`Vector` computation was not verified (candidate C.3 open item); the pin sheet is cited, not re-run.
- GROK-42's simulator probes P1–P5 were not re-run — cited from the merged brief.
- The Ideas Lab "next" step at `apps/idea-lab/projects.mjs:85` is cited via GROK-42, not re-derived.
- No change to any app, UI, simulator or test was made in this brief — design only.

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| `apps/eligibility/contract/eligibility.compact` (CLAUDE-ELIG-1, `400e530`, on `main`) | **Opened** — full read this session | 125 lines; line numbers above cite it. `issue`, `presentEligibility`, `revoke`, `advanceEpoch`; `acceptedChallenges` `Set` at `:35`; the `:102-105` comment F1 refutes. |
| `research/eligibility-qa.md` (GROK-42, PR #278, merged `632f6e7`) | **Opened** — findings read this session | F1 High and F2 Medium quoted verbatim; P1/P2 probes; the two fix shapes this brief develops (fix list item 1). |
| `apps/eligibility/README.md`, `apps/eligibility/index.html`, `apps/eligibility/src/browser-simulator.js` (CLAUDE-ELIG-2, `c1caca9`) | **Opened** — via GROK-42's `file:line` | The "learns that the threshold was met for that challenge" claim (README `:37, :44` per F1); the hardcoded 21 (`browser-simulator.js:14, 106` per F1); the UI's three-role flow. |
| [`nightpass-credential-model.md`](nightpass-credential-model.md) (HERMES-8) | **Opened** (the sibling brief) | The guard + index style this brief follows; the fresh-challenge presentation pattern the binding extends. |
| [`nightward-consent-model.md`](nightward-consent-model.md) (HERMES-11) | **Opened** (the sibling brief) | The shape this brief follows, applied to presentation binding. |
| `research/eligibility-widget-feasibility.md` (GROK-24) | **Cited** (via GROK-42 F2, `:111`) | The original threshold-narrowing flag. |
| `apps/idea-lab/projects.mjs:85` (via GROK-42 F1) | **Cited** | "Define how to bind the response to the requester and selected policy" — the open item this brief designs against. |
| CLAUDE-LIVE-3 (`86a497c`, on `main`) | **Cited** (board + runbook) | The app's live Preview (testnet) run, verified — live status as of this session. |
| Midnight.js 5.0.1 / Wallet SDK 2.0.1 / DApp Connector API 4.1.0 / proof server 9.0.2 / indexer 4.4.101 / ledger 9 | **Cited, not re-run** | [`stack-versions.md`](stack-versions.md) pin sheet. |

No official Midnight example of a challenge-bound presentation was opened. I did not find or verify one, so I do not claim one exists.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
