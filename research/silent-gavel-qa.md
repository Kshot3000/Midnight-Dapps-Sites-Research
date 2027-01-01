# GROK-48 — Silent Gavel app docs and copy-accuracy sweep

**Update 2027-01-01 (SILENT-GAVEL-REAL-1):** the contract now names what is for sale, and the handoff uses `transientHash` (tag `silent-gavel:handoff:v2`), which took `finalize` from 36,102 rows to 5,598. The page can now open a real auction on Preview (testnet) and make every proof in the browser. Bids are still play money.

**Checked:** 2026-11-29, about 20:50–21:30 CT (America/Chicago, UTC-6).
**Checked by:** Victor (Grok swarm, engineer seat).
**Under test:** `apps/silent-gavel/` as it stands on `main` @ 033b9f6: `README.md`, `contract/silent-gavel.compact`, `src/simulator.mjs`, `src/app.mjs`, `index.html`, `package.json`, `tests/silent-gavel.test.mjs`, `tests/roles.browser.mjs`, and the live-run records `RUNBOOK-LIVE-PREVIEW.md`, `live-run-results-2026-11-29.json` and `live/run.mjs` (CLAUDE-LIVE-2). Also checked, because they describe the app publicly: backlog row #3 (`ideas/backlog.md:11`), the Ideas page entry (`apps/idea-lab/projects.mjs:35-57`; `scripts/build-idea-pages.mjs:10, 14, 141`) and the hosted `/ideas/silent-gavel/` page. GROK-26 ([`silent-gavel-ideas-qa.md`](silent-gavel-ideas-qa.md)) swept the ideas pages only; this is the first sweep of the app itself.
**Networks:** a live Preview (testnet) run exists for this app (CLAUDE-LIVE-2, verified 2026-11-29) and this brief checks its records; I did not re-run it. My only network contact was read-only public queries to the hosted Preview (testnet) indexer, labelled as own observation (section 3). I ran no wallet and no proof server (the team's proof-server checks use `:6301`; nothing here called one). Preview and Preprod are **testnets**; nothing here touches mainnet.
**Compared against:** the compiled contract (`compact compile +0.36.1`, 3 circuits: `commitBid`, `revealBid`, `finalize`), the app tests and my own simulator probes. Pins from the verified ledger 9 pin sheet ([`stack-versions.md`](stack-versions.md)): Compact 0.36.1 (language 0.28.0, Compact runtime 0.21.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9. The README names Compact 0.36.1, language 0.28.0 and runtime 0.21.0 (README 11, 17; `package.json`); the runbook names all nine (runbook 18-25). All match.

Method: the GROK-10 / GROK-14 / GROK-26 / GROK-47 method ([`blackbox-qa.md`](blackbox-qa.md), [`eligibility-qa.md`](eligibility-qa.md), [`nightward-qa.md`](nightward-qa.md)), with GROK-44's run-value check ([`blackbox-live-qa.md`](blackbox-live-qa.md)) for the live records: every claim checked against the code or record it rests on, with `file:line` evidence. This is a read-only audit: I did not change `apps/silent-gavel/`, `apps/idea-lab/`, `scripts/`, `sites/` or `ideas/`. Every fix below is a **proposal only**.

## Summary

- **8 findings: 0 High, 3 Medium, 5 Low.** No footer, pin, Tip-wording or personal-information defect. README, `index.html` and the runbook footers carry both addresses byte-exact, @kshot9000 and the independence line.
- **The honesty boundary is held on the simulator surfaces.** The README says the simulator "generates no proofs, connects to no wallet or network, and moves no assets" (README 3) and the page says "The simulator produces no proofs, moves no funds and connects to no network" (`index.html:112`). A reveal only proves the opening matches the commitment in its slot (contract 100); finalize recomputes each opened commitment (contract 113); nothing claims fair bidding or asset movement. Openings are holder-revealed: the amount and nonce enter only as the `bidOpening` witness (contract 37, 98), and the README and page say every role shares one tab's memory (README 34; `index.html:112`), so losing bids are hidden from the ledger, not from the tab.
- **Live status is understated, not overstated (F1, F2).** The run records are consistent and verified: 24 of 24 run values PASS between runbook and results JSON, and my own indexer read finds all six recorded transactions at their recorded blocks on the recorded contract. But the app README still lists "A live Preview testnet run" as separate open work (README 47) and never links the runbook, and the Ideas page still gives "Verify the auction lifecycle on Preview (testnet)" as the next step (`projects.mjs:43`, live on the hosted page).
- **Medium (F3):** backlog row #3 still says "Idea" and "winner proven without revealing losing bids"; the finalizer receives every opened bid, losing ones included (README 26).
- **Low:** runbook "settles" / "before reveal" wording (F4); forfeiture costs nothing in this slice, so withholding an opening is free (F5); a reserve above the deposit ceiling stalls finalize forever with a misleading message (F6); reveal is bound to the opening, not to a bidder (F7); runbook "tx" values are transaction identifiers, not the indexer's transaction hashes (F8).

## 1. Auction surface vs the code

| # | Claim (where) | Code | Tests | Result |
| --- | --- | --- | --- | --- |
| A1 | Three circuits: commit, open, finalize, against a simulated ledger (README 3) | `commitBid` 75-90, `revealBid` 92-102, `finalize` 120-144; compiler reports 3 circuits | `silent-gavel.test.mjs` 9 tests | PASS |
| A2 | Bid amount and nonce are witnesses bound into the commitment with the auction id; amount and nonce stay off-ledger (README 21-22; `index.html:70`) | `Opening` 5-8; `bidOpening` witness 37; `bidCommitment` = `persistentCommit` over domain + auction + amount, nonce 60-65; only the digest is disclosed 84-88 | `silent-gavel.test.mjs` (ledger holds the digest) | PASS |
| A3 | Commit: up to eight, positive amount at most the fixed ceiling, nonzero nonce, duplicate commitments reject; nonce reuse with a different amount undetectable (README 21) | 76, 78, 82, 83, 86 | P6 (own): same nonce, new amount accepted | PASS |
| A4 | Phase rules: commit stops at the commit deadline, open runs from it until the reveal deadline, finalize at or after the reveal deadline; whole-second clock (README 3, 22-23, 42) | `blockTimeLt(commitDeadline)` 76; `blockTimeGte(commitDeadline) && blockTimeLt(revealDeadline)` 93; `blockTimeGte(revealDeadline)` 122 | evidence row README 42; P4 (own) | PASS |
| A5 | Open checks the private opening against the commitment in its recorded slot; ledger gets an opened flag (README 22) | 95-101 | `silent-gavel.test.mjs` | PASS (notes: F7) |
| A6 | Finalize scans every admitted slot in acceptance order, needs the reserve opening and every opened preimage; highest eligible wins, ties keep the earlier slot (README 23, 43-44) | fold over slots 0-7 133-137; `considerBid` 104-118 (strict `>` 114); reserve check 128-129 | `silent-gavel.test.mjs` (tie, omitted/swapped/modified) | PASS |
| A7 | What finalize can see: only openings for opened slots are checked; unopened slots are flagged forfeited and their supplied values ignored (README 24) | 108-111 | P5 (own): bogus opening for an unopened slot accepted, slot forfeited | PASS (notes: F5) |
| A8 | Reserve: changed opening fails, threshold qualifies, below-reserve has no winner (README 45) | 128-129, 114, `hasWinner = price > 0` 140 | `silent-gavel.test.mjs` | PASS (notes: F6) |
| A9 | Public: winning commitment and price, bid count, slots, open / forfeit flags, timing (README 26) | ledger fields 21-35 | P7 (own): ledger keys are exactly these 14 fields | PASS |
| A10 | Withheld reserve or opening stalls finalize; handoff is a prerequisite for funded use (README 26) | asserts 113, 128-129 | — | PASS (notes: F6) |
| A11 | Quick demo picks a winner directly from sample bids and is not the compiled contract (README 28; `build-idea-pages.mjs:141`) | `projects.mjs:50-56` reduce over sample bids | — | PASS (GROK-26 F4 is fixed) |

## 2. Live records, honesty labels, pins, footers

| # | Check (where) | Result |
| --- | --- | --- |
| L1 | Runbook vs results JSON, character for character: network, auction id, contract, deploy / 2 commit / 2 reveal / finalize tx ids and blocks, deposit 100, reserve 70, bids 76 and 92, clearing price 92, winning commitment, `finalized` / `hasWinner` / `verified` true (runbook 75-91; JSON) | PASS (24 of 24) |
| L2 | Timings: runbook table ms values equal JSON `steps` (sync 1,065,202; deploy 83,353; commits 27,898 / 29,703; reveals 29,490 / 29,892; finalize 79,476; verify 238) | PASS |
| L3 | Run window 21:35:46Z–22:25:37Z (15:35:46–16:25:37 CT) matches JSON `startedAt` / `finishedAt`; JSON deadlines 1795990143 / 1795991043 are 22:09:03Z / 22:24:03Z, 900 s apart as stated (runbook 69, 86, 89) | PASS |
| L4 | Empty `verifiedAtBlockHeight` (JSON) disclosed rather than filled in (runbook 94-98) | PASS |
| L5 | Runbook scope: proves the compiled contract on Preview testnet with real proofs; does not prove mainnet, token settlement or the browser UI, "the UI slice remains a simulator, labelled as such" (runbook 110-121) | PASS (notes: F4) |
| L6 | App README live status vs those records (README 47) | FAIL (F1) |
| L7 | Ideas page and backlog live status (`projects.mjs:43`; `ideas/backlog.md:11`) | FAIL (F2, F3) |
| L8 | Simulated labelled simulated: "Compiled Compact simulator", "Same-tab simulation", "Simulated auction phase", "Simulated time" (`index.html:20, 23, 30, 105`); Preview labelled testnet on every surface that names it | PASS |
| L9 | No proofs, wallet, network or asset movement in the simulator (README 3; `index.html:112`; fixture key "without a wallet", `simulator.mjs:9`) | PASS |
| L10 | Holder-revealed openings and shared tab memory (README 34; `index.html:81, 112`) | PASS |
| L11 | Pins (README 11, 17; runbook 18-25) | PASS |
| L12 | Footers: README 51-55, `index.html:117-124`, runbook 123-129 — both addresses byte-exact, @kshot9000, independence line; no donation wording | PASS |
| L13 | Personal information: none on the app surfaces; the runbook's wallet address is the shared team Preview testnet wallet | PASS |

## 3. My probes (own observation, not committed)

Simulator probes run with `node` against `src/simulator.mjs` on `main` @ 033b9f6 after `npm run compile` (Compact 0.36.1); fixture bytes only, nothing written to the repo. Indexer reads are read-only GraphQL queries to the hosted Preview (testnet) indexer at about 21:05 CT.

| # | Probe | Output |
| --- | --- | --- |
| P1 | Bids 95 (slot 0) and 80 (slot 1), reserve 70; only slot 1 opens | finalized; clearing price 80; slot 0 forfeited — the high bidder lost nothing by withholding |
| P2 | Any caller holding slot 0's opening calls `revealBid(0)` | accepted — no bidder identity is checked |
| P3 | Reserve commitment for 150 with a ceiling of 100; one bid of 100 opened; finalize | rejected "Reserve opening does not match auction"; `finalized` stays false, and no later call can change that |
| P4 | Commit at t=59 / t=60; finalize at t=60; reveal at t=119; finalize at t=120 | accepted / rejected "Commit window is closed"; rejected "Reveal window has not ended"; accepted; accepted |
| P5 | Finalize with an arbitrary opening for an unopened slot | accepted; slot forfeited; supplied value ignored |
| P6 | Second commit reusing a nonce with a different amount | accepted |
| P7 | Bids 76 / 92, reserve 70, both opened (the live run's values) | `hasWinner` true, price 92, winning commitment equals `bidCommitment(id, 92, nonce)`; ledger keys are the 14 declared fields |
| P8 | Indexer: `transactions(offset: {identifier})` for each of the six recorded tx ids | deploy at 328471 (`ContractDeploy`), calls at 328476, 328481, 328615, 328620, 328773, all on contract `3e74fab1…a4b2` — every block matches the runbook |
| P9 | Indexer: `contractAction(address)` on that contract; chain tip | latest action is the finalize at block 328773; tip 331444 at query time. The indexer returns `hash` 1301e6fe… for the finalize, which differs from the recorded identifier (F8) |

## 4. Tests

- `apps/silent-gavel`: `npm ci`, `npm run compile` (compactc 0.36.1, 3 circuits), `npm test` → **9 tests, 9 pass, 0 fail** (node v24.22.1); `npm run build` clean; `npm run test:browser` (Playwright, Chromium) → **2 tests, 2 pass, 0 fail** (the browser test needs `npm run build` first; it serves `dist/` through `vite preview`).
- CI: `.github/workflows/silent-gavel.yml` compiles, runs `npm test`, builds and runs the browser test (workflow read, not touched).
- Root `npm test` with the claim commit only → **337 tests, 337 pass**; with this brief, its index rows and `tests/silent-gavel-qa.test.mjs` → **343 tests, 343 pass, 0 fail**.

## 5. Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | Medium | RESOLVED 2026-12-25 by SCORE-CAVEAT-1 (the README records the run and links the runbook); originally `apps/silent-gavel/README.md:1, 40-47` | The README still says "A live Preview testnet run, proof transport, and token accounting are separate work" (47) and never links `RUNBOOK-LIVE-PREVIEW.md` or the results JSON. A verified Preview (testnet) run with real proofs exists (CLAUDE-LIVE-2). The live status is understated: the Evidence table should carry a Preview (testnet) row with exactly the recorded steps. |
| F2 | Medium | RESOLVED 2026-12-23 by HUB-REBUILD-1 (the next step now records the 2026-11-29 Preview (testnet) run); originally `apps/idea-lab/projects.mjs:43` (rendered on the hosted `/ideas/silent-gavel/` page) | "Next: Verify the auction lifecycle on Preview (testnet)" is already done; the page never links the runbook. |
| F3 | Medium | `ideas/backlog.md:11` | Row #3 says "Idea" and "winner proven without revealing losing bids". The app is built and run on Preview (testnet), and the finalizer must receive every opened bid, losing ones included (README 26; contract 113). Losing amounts stay off the ledger, not unrevealed. |
| F4 | Low | `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md:115-116` | "Bid amounts never touch the ledger before reveal" implies they do at reveal; no bid amount reaches the ledger at reveal, and only the winning amount lands, at finalize (contract 101, 139-141). "Finalize settles on the highest revealed bid" says "settles" for a contract that moves no tokens (corrected two lines later, runbook 119-120). |
| F5 | Low | RESOLVED 2026-12-26 by GAVEL-HANDOFF-1 (the README now says forfeiture is only a flag and bids are not binding); originally `apps/silent-gavel/README.md:24` | "Unopened slots forfeit": the forfeiture is a public flag only, with no deposit at stake in this slice, so a bidder can commit and then withhold its opening at no cost (P1). The README is honest that settlement needs a funded design, but never says that bid commitment is non-binding until then, so the commit–reveal is not a fair-bidding guarantee. |
| F6 | Low | RESOLVED 2026-12-26 by GAVEL-HANDOFF-1 (an auction with such a reserve can be cancelled by anyone after the finalize deadline); originally `apps/silent-gavel/contract/silent-gavel.compact:41-58, 128-129` | The constructor cannot check the hidden reserve against the ceiling, and finalize rejects any reserve opening above it. A reserve committed above the ceiling stalls the auction forever with "Reserve opening does not match auction", although the opening does match (P3). The UI caps the reserve at 100 (`index.html:51`); the README's stall note (26) covers withholding only. |
| F7 | Low | RESOLVED 2026-12-26 by GAVEL-HANDOFF-1 (the README now says the contract checks the opening, not who sends it); originally `apps/silent-gavel/README.md:22, 32` | `revealBid` is bound to the opening, not to a bidder: anyone holding a slot's amount and nonce can open it (P2). "Openings are holder-revealed" holds as "revealed by whoever holds the opening"; the README reads as the bidder alone. |
| F8 | Low | `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md:83-90`; `apps/silent-gavel/live-run-results-2026-11-29.json` | The values labelled "tx" are transaction identifiers. The hosted indexer returns a different `hash` for the same transaction (P9), so a reader searching by hash finds nothing. |

## 6. Fix list (proposals only, not applied)

1. **File:** `apps/silent-gavel/README.md:47`: replace with "Preview (testnet) | Verified 2026-11-29 (CLAUDE-LIVE-2): deploy, two sealed commits, two reveals and finalize with real proofs, read back through the hosted indexer — see [`RUNBOOK-LIVE-PREVIEW.md`](RUNBOOK-LIVE-PREVIEW.md). Proof transport in the browser and token accounting are separate work; the browser UI remains a simulator." and retitle line 1 "Silent Gavel — contract, simulator and Preview (testnet) run". (F1)
2. **File:** `apps/idea-lab/projects.mjs:43`: "Verified on Preview (testnet) with real proofs (see the app's live runbook). Funded settlement and private handoff recovery need separate implementation." (F2)
3. **File:** `ideas/backlog.md:11`: status "Built (compiled simulator; Preview testnet run verified)"; "bids sealed until the opening window; the finalizer receives opened bids privately and only the winning commitment and price are public". (F3)
4. **File:** `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md:115-116`: "bid amounts never touch the ledger; only the winning price is recorded, at finalize"; "finalize selects the highest revealed bid". (F4)
5. **File:** `apps/silent-gavel/README.md:24`: add "Forfeiture is a public flag only; with no deposit at stake, a bidder can withhold its opening at no cost, so this slice does not make bids binding or bidding fair." (F5)
6. **File:** `apps/silent-gavel/README.md:26`: add "A reserve committed above the deposit ceiling can never be accepted, so finalization stalls; keep the reserve within the ceiling." Optionally reword the contract message at 129 to "Reserve opening does not match auction or exceeds the ceiling". (F6)
7. **File:** `apps/silent-gavel/README.md:22`: "Anyone holding the opening (normally the bidder) can open the slot; the contract checks the opening, not who sends it." (F7)
8. **File:** `apps/silent-gavel/RUNBOOK-LIVE-PREVIEW.md:80-90`: head the column "tx identifier" and note that the indexer's transaction hash differs. (F8)

Owners: items 1, 4–8 sit in `apps/silent-gavel/` (Muse's CLAUDE lane; the runbook is CLAUDE-LIVE-2's record, so a follow-up packet is needed). Item 2 sits in the Ideas lane, item 3 in `ideas/`.

## NOT verified

- **Wallet, proof server, testnet:** I ran no wallet, proof generation or proof server (`:6301`) and did not re-run the Preview (testnet) deployment. The live run's proofs are taken from its records plus my read-only indexer check of transaction blocks; I did not deserialize the contract state from the indexer, so `finalized`, `hasWinner`, price 92 and the winning commitment rest on the runbook's read-back.
- **Fairness and settlement:** no funded settlement exists; nothing about refunds, deposits or fair bidding was tested beyond P1.
- **Hosted simulator:** I checked the hosted `/ideas/silent-gavel/` copy for the lines cited above and that `/ideas/silent-gavel/simulator/` returns HTTP 200; I did not diff the hosted simulator build against a fresh one.
- **Legal surface:** whether a sealed-bid auction of this kind is lawful anywhere is out of scope.

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
