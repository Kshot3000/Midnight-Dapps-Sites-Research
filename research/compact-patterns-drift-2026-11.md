# HERMES-12 — HERMES-6 pattern-card drift re-verification

**Task:** HERMES-12 — for each HERMES-6 pattern card, check the stated invariant / features against the extracted snippet core; report any drift with file/line on both sides. **Checked:** 2026-11-29 (compile sweep, card extraction) and 2026-11-30 (re-check after rebase, doc-link check, rebase safety). **Network:** no chain interaction — compile and reads only; nothing was deployed, proven or run on Preview.

**Stack:** compactc 0.36.1 (7fa3a117c 2026-11-11) / language 0.28.0 — the verified matrix (`stack-versions.md`); the cards' self-reported toolchain (`apps/compact-playground/catalogue.json:3-6`) carries the same strings.

## Scope

54 cards in `apps/compact-playground/catalogue.json` (`cardCount` 54, `snippetCount` 51, lines 7-8); 51 snippet cores in `apps/compact-playground/snippets/`; the 3 reference-only cards (D4, D5, D9) carry no snippet core.

## Method — exact commands

1. **Compile:** per-snippet `compactc 0.36.1 (7fa3a117c 2026-11-11) --skip-zk <core>.compact` (offline, WSL, node v26.12.1) — 2026-11-29.
2. **Cross-check:** invariant / features text extracted from `catalogue.json` per card; tokenized case-insensitive substring match against each snippet core; every zero-token-hit card re-read in full and cited file/line on both sides (re-run 2026-11-30 on the rebased branch).
3. **Doc links:** each of the 7 unique URLs the cards cite, fetched live 2026-11-30; checked against midnight-docs main (6908cc9, local clone).
4. **Rebase safety:** `git diff fad66b0..HEAD -- apps/compact-playground/snippets/` — empty.
5. **Tests:** `npm test` (root suite + `apps/compact-playground/` suite).

## Result: 1 Low finding (dead citation link); zero invariant or feature drift

- **Compile:** 51/51 snippet cores PASS — no core has drifted out of a compiling state on the pinned toolchain.
- **Invariants:** 51/51 hold. 8 cards zeroed the mechanical token check; all 8 were re-read in full (table below) — the invariant is expressed in each snippet.
- **Features:** every language-feature claim holds; 1 finding — a b3 citation link 404s (F1).

### F1 (Low) — b3-domain-identity cites a 404 doc page

- **Card side:** `apps/compact-playground/catalogue.json:160` — the features line cites `[crypto](https://docs.midnight.network/compact/standard-library/crypto.md)`.
- **Site side:** live 404, "The page does not exist at this URL" (fetched twice, 2026-11-30); midnight-docs main (6908cc9): `docs/compact/standard-library/` contains only `_category_.yaml`, `exports.md` and `README.md` — no `crypto.md`. The local clone is shallow (18 commits); whether the page ever existed at that path cannot be established.
- **The claim itself is still correct:** `persistentHash` + `pad` are listed on the live `standard-library.md` index (whose "Cryptographic signature types and functions" section sits at `docs/compact/standard-library/README.md:85` in the repo clone) and in `exports.md`.
- **Proposal only (the card is Muse's; no edits made):** re-point the `[crypto]` citation to `https://docs.midnight.network/compact/standard-library.md`.

### Adjudication table — the 8 mechanical flags, all HOLD, no drift

| Card (invariant line) | Why the mechanical check flagged it | Snippet side expressing the invariant |
| --- | --- | --- |
| a3-state-machine (`catalogue.json:42`) | invariant is prose; no token appears literally in code | `snippets/a3-state-machine.compact:5` single `export enum Phase`; `:13` `assert(phase == Phase.IDLE)` in `start`; `:18` `assert(phase == Phase.RUNNING)` in `finish` — both transitions assert the phase they exit |
| a5-collections (`catalogue.json:68`) | same | `:4-6` `export ledger scores: Map<…>; seen: Set<…>; rounds: Counter;`; `:10` `seen.member(key)`; `:13` `rounds.increment(1)` |
| b4-salted-commitments (`catalogue.json:172`) | same | `:13-15` per-identity `ballotSalt`; `:18-20` `persistentCommit<Vote>(v, salt)`; `:9-11` comment notes the count-time check of the opening |
| b9-identity-private-behavior-public (`catalogue.json:237`) | same | `:4` public `export ledger acts: Map<…>`; `:9` `witness localSecretKey()`; `:15` pseudonym `disclose(getDappPublicKey(localSecretKey()))`; `:17` `acts.insert(p, prev + 1)` |
| c1-mint-unshielded (`catalogue.json:250`) | same | `:13-17` `mintUnshieldedToken(disclose(domain), 1, left<ContractAddress, UserAddress>(kernel.self()))`; `:18` `tokenType(disclose(domain), kernel.self())`; `:6-8` comment records same domain → different tokens per contract |
| d1-schnorr-two-routes (`catalogue.json:432`) | same | `:9` `export ledger adminKey: JubjubPoint;` (public key held on the ledger); `:14` in-proof `assert(jubjubSchnorrVerify<1>(msg, signature, adminKey), …)` — the network rejects forgeries; route B (pre-signed verify) is cited in the card rather than inlined, a card design choice, not drift |
| e1-commit-reveal (`catalogue.json:549`) | same | `:9` `export sealed ledger hiddenPrice`; `:20-22` constructor commits at deploy; `:28` `assert(commitPrice(minPrice, salt) == hiddenPrice, …)` before the `:30` disclosure |
| e7-role-rotation (`catalogue.json:627`) | same | `:25` `rotateAdmin(newAdmin: AdminPublicKey)` as the public argument; `:28` the single equality assert; `:29` the single ledger write; `:14` the secret stays witness-only |

## Test evidence (2026-11-30, branch HEAD on main 72f5442)

- Canonical LF tree: root suite 389/390 pass, playground suite 11/11 pass. The single root failure is `tests/byline-guard.test.mjs` failing on its own Windows path handling — it builds a doubled-drive path (`C:\C:\...\sites`) from `new URL("..", import.meta.url)` and hits `ENOENT scandir` before reading any file; it fails identically with no files changed and is unrelated to this branch.
- Windows CRLF worktree: root suite — 52 failures on main (72f5442) and 52 on this branch, the failure set byte-identical (sorted diff empty), all in the pre-existing environment class (section-header parsing, byte-exact line-ending comparisons, the byline-guard path bug above); playground suite — the same 2 byte-exact CRLF↔LF comparison failures (`every snippet byte-matches the first compact block of its card`, `browser data is a faithful snapshot of the catalogue and snippets`) on main and on this branch, snippet content semantically identical (rebase safety: the snippets diff vs `fad66b0` is empty). The branch adds no new failures against main in the same environment.

## What was NOT verified

- No proving run (the compile gate is `--skip-zk`), no live run on Midnight Preview.
- No edits to the cards, the catalogue or the snippets (proposal only; the cards are Muse's).
- The 3 reference-only cards (D4, D5, D9) have no snippet core to cross-check against; their content is cited/historical material, not pattern cores.
- midnight-docs local clone is shallow (18 commits) — whether `crypto.md` ever existed at that path is not established.


Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
