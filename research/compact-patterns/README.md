# Compact Pattern Library — Wave 1 (HERMES-6)

**Task:** backlog idea #9 (Compact Playground + Snippet Library — "tested Compact patterns for voting, credentials, auctions, escrow"), wave 1 of the card authoring task authorized by the HERMES-4 outline. Claimed 2026-11-27 (commit 7f9b324), card work 2026-11-28.
**This file is the wave's source of truth for scope and progress** — any resuming tick reads this table and continues where it stops.

## Scope

One markdown card per outline pattern row (sections A–E, `research/compact-patterns-outline.md`) that feeds any of the four domains, plus the four invented-gap cards (gaps 1–4 of the outline's gap list). Total: **54 cards** (50 row cards + 4 gap cards).

- E4 (battleship claim/re-verify) is **out of wave-1 scope** — battleship is a game, not one of the four domains. It stays in the outline for a later wave.
- A card is written once and may serve several domains (e.g. A2 serves voting, auctions, escrow); the domain map below lists every assignment.
- **Reference-only cards** (language-repo examples, not CI-verified, no compile gate expected): D4, D5, D9, and D6 unless the stdlib gate below passes.
- **Invented cards** (gaps 1–4): no official example exists; the code is authored here, compile-gated, and the card states the claimed privacy boundary plus exactly what was tested (compile only, this wave).

## Domain map

| Domain | Cards |
|---|---|
| Voting | A1, A2, A3, A4, A5, A7, A8, B1, B3, B4, B6, D3, D7, E1, E2, E9 |
| Credentials | A6, A7, A8, A9, B2, B3, B5, B7, B8, B9, D1, D2, D4 (ref), D5 (ref), D6, D8, E5, E6, E7, GAP-1 |
| Auctions | A2, A3, B4, C1, C2, C3, C4, C14, E1, E3, E8, E9, GAP-2, GAP-3 |
| Escrow | A2, A4, A5, A6, A8, A9, B1, B3, B5, B8, B9, C5, C6, C7, C8, C9, C10, C11, C12, C13, D1, D6, D8, E9, E10, GAP-4 |

## Conventions

- **Template:** the outline's pattern-card template (name, privacy job, Compact features, canonical example with file:lines, code block, compile-gate result, documented leaks/traps copied verbatim from example source comments where present, Verified line). Cards add a `Code (pattern core — trimmed to compile standalone)` label and a per-card footer.
- **Compile gate (mandatory before a card counts as done):** offline `compactc 0.36.1 (7fa3a117c 2026-11-11) --skip-zk <src> <outdir>` on the octanode WSL host, language `0.28` pinned exactly (0.27 is rejected, exit 255 — outline, tested). Gate line format: `GATE <name> exit=<rc> toolchain=0.36.1 (7fa3a117c 2026-11-11) <UTC timestamp>`.
- **No runtime/devnet leg in wave 1** — the outline's verification plan item 1 (offline compile) is this wave's bar; runtime (item 2) is a later wave. No testnet, no funds, no wallets, no sign-ups.
- **Canonical examples:** `midnightntwrk/midnight-examples` @ `953f864` (CI-verified; local `.ref` clone at the same commit). Line numbers cite that commit.
- **D1 route (per outline Q3, Muse-answered):** both the stdlib `jubjubSchnorrVerify` route and the witness-assisted module route (zk-loan's `schnorr.compact`) are presented; neither is labelled endorsed — upstream has not documented a preference.
- **Card code** is a trimmed pattern core (minimal contract that compiles standalone), not the full example contract — full source is cited at file:lines. Verbatim quotes from example source comments are re-verified against the local clone at authoring time.

## Progress (wave 1)

Status: ✅ = card written + gate exit 0 this session · ⬜ = queued.

### ✅ Done (54 cards, all compile-gated or reference-only, 2026-11-28/29 UTC, offline --skip-zk)

| ID | Card file | Domains | Gate line |
|---|---|---|---|
| A2 | `a2-sealed-fields.md` | voting, auctions, escrow | `GATE a2-sealed-fields exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-28T04:46:45Z` |
| A1 | `a1-basic-fields.md` | voting, credentials | `GATE a1-basic-fields exit=0 … 2026-11-28T07:10:46Z` |
| A4 | `a4-round-counter.md` | voting, escrow | `GATE a4-round-counter exit=0 … 2026-11-28T07:10:47Z` (canonical: writing.md lock example, docs) |
| A7 | `a7-pure-circuits.md` | voting, credentials | `GATE a7-pure-circuits exit=0 … 2026-11-28T07:10:48Z` |
| A8 | `a8-constructor-init.md` | all | `GATE a8-constructor-init exit=0 … 2026-11-28T07:10:48Z` |
| A3 | `a3-state-machine.md` | voting, auctions | `GATE a3-state-machine exit=0 … 2026-11-28T04:46:46Z` |
| A5 | `a5-collections.md` | voting, escrow | `GATE a5-collections exit=0 … 2026-11-28T04:49:40Z` (2nd attempt; 1st failed: missing stdlib import → `unbound identifier Counter`) |
| B1 | `b1-disclose.md` | voting, credentials, escrow | `GATE b1-disclose exit=0 … 2026-11-28T04:46:48Z` + negative control `GATE b1-disclose-NEGATIVE exit=255 … 04:46:47Z` (enforcer error quoted in card) |
| B3 | `b3-domain-identity.md` | voting, credentials | `GATE b3-domain-identity exit=0 … 2026-11-28T04:46:48Z` |
| B4 | `b4-salted-commitments.md` | voting, auctions | `GATE b4-salted-commitments exit=0 … 2026-11-28T04:46:49Z` |
| B6 | `b6-nullifiers.md` | voting | `GATE b6-nullifiers exit=0 … 2026-11-28T05:26:32Z` (final comments) |
| C1 | `c1-mint-unshielded.md` | auctions | `GATE c1-mint-unshielded exit=0 … 2026-11-28T06:17:23Z` |
| C2 | `c2-send-unshielded.md` | auctions | `GATE c2-send-unshielded exit=0 … 2026-11-28T06:17:24Z` |
| C3 | `c3-native-night.md` | auctions, escrow | `GATE c3-native-night exit=0 … 2026-11-28T06:17:25Z` |
| C4 | `c4-balance-guards.md` | auctions | `GATE c4-balance-guards exit=0 … 2026-11-28T06:22:16Z` (2nd attempt; uncast uint sum) |
| D1 | `d1-schnorr-two-routes.md` | credentials, escrow | route A `GATE d1-schnorr-route-a exit=0 … 2026-11-28T08:02:22Z` (comparison card; route B cited from zk-loan, CI-verified) |
| D2 | `d2-witness-arithmetic.md` | credentials | `GATE d2-witness-arithmetic exit=0 … 2026-11-28T08:02:23Z` (2nd attempt; `pure` circuit may not call a witness) |
| D3 | `d3-merkle-membership.md` | voting | `GATE d3-merkle-membership exit=0 … 2026-11-28T04:46:51Z` |
| D4 | `d4-historic-merkle.md` | credentials | **reference-only** (language repo zerocash + proposal) |
| D5 | `d5-external-ecdsa.md` | credentials | **reference-only** (language repo `examples/ecdsa/`, `examples/secp256k1/`) |
| D6 | `d6-hashing-suite.md` | credentials, escrow | `GATE d6-hashing-suite exit=0 … 2026-11-28T08:02:24Z` (2nd attempt; explicit generic args required) — gap closed: first use of keccak256/sha512/hashToCurve |
| D7 | `d7-x25519-ballot.md` | voting | `GATE d7-x25519-ballot exit=0 … 2026-11-28T04:46:51Z` |
| D8 | `d8-signature-binding.md` | credentials, escrow | `GATE d8-signature-binding exit=0 … 2026-11-28T08:02:24Z` (2nd attempt; `jubjubSchnorrVerify<1>` explicit generic) |
| D9 | `d9-emit-events.md` | all | **reference-only** — no example uses `emit` (gap card; stdlib events list cited) |
| E1 | `e1-commit-reveal.md` | voting, auctions, credentials | `GATE e1-commit-reveal exit=0 … 2026-11-28T06:17:26Z` |
| E2 | `e2-allowlisted-participation.md` | voting | `GATE e2-allowlisted-participation exit=0 … 2026-11-28T07:10:49Z` |
| E9 | `e9-deadline-gating.md` | voting, auctions, escrow | `GATE e9-deadline-gating exit=0 … 2026-11-28T07:24:39Z` (2nd attempt; 1st failed: `blockTimeGte` needs the stdlib import) |
| E3 | `e3-inproof-property.md` | auctions | `GATE e3-inproof-property exit=0 … 2026-11-28T06:17:27Z` |
| E8 | `e8-settlement-deposit.md` | auctions | `GATE e8-settlement-deposit exit=0 … 2026-11-28T06:17:28Z` |
| GAP-2 | `gap2-sealed-bid-fund.md` | auctions | **invented** · `GATE gap2-sealed-bid-fund exit=0 … 2026-11-28T06:22:18Z` (2nd attempt; `bidderKey` name collision) |
| GAP-3 | `gap3-multi-round-outbid.md` | auctions | **invented** · `GATE gap3-multi-round-outbid exit=0 … 2026-11-28T06:17:29Z` |
| A6 | `a6-struct-nominal.md` | credentials | `GATE a6-struct-nominal exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-28T23:17:43Z` + negative control `GATE a6-struct-nominal-NEGATIVE exit=255 … 23:17:46Z` (nominal type error quoted in card) |
| A9 | `a9-bounded-execution.md` | credentials, escrow | `GATE a9-bounded-execution exit=0 … 2026-11-28T23:17:47Z` |
| B2 | `b2-witness-callbacks.md` | credentials | `GATE b2-witness-callbacks exit=0 … 2026-11-28T23:17:48Z` |
| B5 | `b5-transienthash.md` | credentials, escrow | `GATE b5-transienthash exit=0 … 2026-11-28T23:17:49Z` |
| B7 | `b7-dapp-key-roles.md` | credentials | `GATE b7-dapp-key-roles exit=0 … 2026-11-28T23:17:51Z` (getDappPub* function verified in 5/13 contracts; zk-loan variant noted) |
| E5 | `e5-attestation.md` | credentials | `GATE e5-attestation exit=0 … 2026-11-28T23:17:52Z` (earlier same-day attempt: enforcer rejected a witness-branch writing the ledger) |
| E7 | `e7-role-rotation.md` | credentials | `GATE e7-role-rotation exit=0 … 2026-11-28T23:17:53Z` (earlier same-day attempt: bare `Bytes<32>` tuple slot parse error) |
| B8 | `b8-ownpublickey-antipattern.md` | credentials, escrow | `GATE b8-ownpublickey-antipattern exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:24Z` |
| B9 | `b9-identity-private-behavior-public.md` | escrow | `GATE b9-identity-private-behavior-public exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:26Z` |
| C5 | `c5-receive-shielded.md` | escrow | `GATE c5-receive-shielded exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:26Z` |
| C6 | `c6-fresh-nonce-coins.md` | escrow | `GATE c6-fresh-nonce-coins exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:27Z` |
| C7 | `c7-insert-coin-pot.md` | escrow | `GATE c7-insert-coin-pot exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:28Z` |
| C8 | `c8-send-shielded-paths.md` | escrow | `GATE c8-send-shielded-paths exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:29Z` |
| C9 | `c9-merge-coin-payouts.md` | escrow | `GATE c9-merge-coin-payouts exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:29Z` |
| C10 | `c10-burn.md` | escrow | `GATE c10-burn exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:30Z` |
| C11 | `c11-mip0011-token.md` | escrow | `GATE c11-mip0011-token exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:31Z` (full MIP-0011 token section from chips, trimmed) |
| C12 | `c12-evolvenonce-not-composed.md` | escrow | `GATE c12-evolvenonce-not-composed exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:31Z` |
| C13 | `c13-shielded-escrow-commit.md` | escrow | `GATE c13-shielded-escrow-commit exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:32Z` |
| C14 | `c14-mip0004-unshielded.md` | auctions | `GATE c14-mip0004-unshielded exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:33Z` (docs page stale — code from the CI-verified example) |
| E6 | `e6-ownership-proof.md` | credentials | `GATE e6-ownership-proof exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:33Z` |
| E10 | `e10-cross-contract-identity.md` | escrow | `GATE e10-cross-contract-identity exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:34Z` (C2C protocol gap documented) |
| GAP-1 | `gap1-portable-credentials.md` | credentials | **invented** · `GATE gap1-portable-credentials exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T03:03:35Z` (compile-gated only, no runtime test in wave 1) |
| GAP-4 | `gap4-timelock-escrow.md` | escrow | **invented** · `GATE gap4-timelock-escrow exit=0 toolchain=0.36.1 (7fa3a117c 2026-11-11) 2026-11-29T04:05:36Z` (4th attempt — see NOT-verified note: no integer-division operator in Compact) |

**All four domains complete: voting 16/16, credentials 20/20, auctions 14/14, escrow 26/26. Wave 1 (54/54 cards) is COMPLETE 2026-11-29 UTC — the wave-1 PR is opening from this session.**

### ⬜ Queued (0 cards)

Nothing left in queue — every wave-1 card (the 50 row cards + the 4 invented-gap cards) is done and gated.

## How to resume (for future ticks)

Wave 1 is COMPLETE (54/54, 2026-11-29 UTC). The wave-1 draft PR is opening from the same session (title `Hermes:`) with: what was verified live (every card's compile gate, 0.36.1 `--skip-zk`), what was NOT verified (no runtime leg — see below), and the Silent Gavel auction handoff for Sol (four scenarios, in the PR body per the feed). A future wave (wave 2) would pick up: the outline's verification-plan item 2 (runtime/simulator leg for the cards), E4 (out of wave-1 scope), and any new patterns Muse queues on the board.

## What was NOT verified (this wave so far)

- No runtime/simulator/devnet results — compile gate only (outline verification plan item 1; item 2 is a later wave). GAP-1 and GAP-4 are INVENTED patterns: compile-gated only, no runtime test — the cards say so in their status line.
- No testnet, mainnet, funds, wallets, or sign-ups of any kind.
- Language-repo reference examples (D4/D5/D9 citations) were not compiled against 0.36.1 — cited as reference only.
- D6 gate attempt made this session — passed (see Done table); the gap note (no example uses the hashing suite) stands.
- GAP-4 gate history (honest record): 4 attempts — (1) the Compact parser rejects integer division `/` (the operator is absent; unused across all 13 midnight-examples), so the percentage split became a resolver-supplied bounded amount; (2) B1 — passing a circuit argument directly to `blockTimeLt` / `receiveUnshielded` / a ledger write without `disclose` is an enforcer error; the fix discloses into locals first, exactly as the E9 core does.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
