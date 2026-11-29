# BlackBox sponsor-relay SDK verification (GROK-37)

Checked 2026-11-29 against the published typings of `@midnightntwrk/wallet-sdk@2.0.1` / `@midnightntwrk/wallet-sdk-facade@5.0.1`, the Midnight.js 5.0.1 packages, the team's `midnight-examples` tree (upstream `953f8648b20d82bf5ebf486381f62a1aa2d22d3c`, toolchain pin midnight-js 5.0.1 and wallet-sdk 2.0.1), and official docs. No transaction was signed, no proof server was started, and no Preview (testnet) or Preprod (testnet) node was used.

## 1. Question

BlackBox Phase 3 (`research/blackbox-spec.md`, the DUST sponsorship paragraph under §7) is written against a two-phase fee-sponsorship flow whose call names were labelled verify-before-build: the client proves locally, balances with `tokenKindsToBalance: ['shielded', 'unshielded']` (excluding `'dust'`), binds; a relay adds `'dust'` via `balanceFinalizedTransaction`, signs, and submits. This brief confirms or refutes those names and signatures against primary sources, with no guessing.

## 2. Sources I opened

| Source | What it is | Version / revision |
| --- | --- | --- |
| `@midnight-ntwrk/midnight-js-types`, `midnight-js-contracts`, `midnight-js-utils`, `midnight-js-protocol` | Installed Midnight.js packages | **5.0.1**, installed from the npm registry into a scratch directory on 2026-11-29 (the examples tree on this box is pinned to 5.0.1 but did not have `node_modules` installed) |
| `@midnightntwrk/wallet-sdk` | Wallet SDK barrel | **2.0.1** (same install) |
| `@midnightntwrk/wallet-sdk-facade` | Facade typings and implementation | **5.0.1** (`dist/index.d.ts`, `dist/index.js`) |
| `@midnightntwrk/wallet-sdk-abstractions` | `UnboundTx` / `FinalizedTx` handle types | **3.0.0** (`dist/WalletTransaction.d.ts`) |
| Team examples workspace `midnight-examples` | Official examples, including `examples/private-party` | git `953f8648b20d82bf5ebf486381f62a1aa2d22d3c`; `toolchain.json` pins `"midnight-js": "5.0.1"` and `"wallet-sdk": "2.0.1"` |
| [Sponsor transaction fees with DUST](https://docs.midnight.network/guides/dust-sponsorship) | Official guide (fetched 2026-11-29) | Describes the private-party wrappers |
| [Wallet SDK API Reference](https://docs.midnight.network/api-reference/wallet-sdk) | Official API reference (fetched 2026-11-29) | Sponsorship snippet uses a three-argument form |
| [Midnight wallet SDK](https://docs.midnight.network/sdks/official/wallet-developer-guide) | Official developer guide (fetched 2026-11-29) | Banner: the page is still written against ledger 8 versions |

Pinned stack named in this brief, matching the repo's verified matrix: Compact **0.36.1** / language **0.28.0** / compact-runtime **0.21.0** / Midnight.js **5.0.1** / wallet-sdk **2.0.1** / DApp Connector **4.1.0** / proof server **9.0.2** / indexer **4.4.101** / ledger 9. This verification did not start a proof server; the repo's bind port remains **:6301**. Preview and Preprod are **testnets**.

## 3. Verdict table

| Call or parameter | Verdict | Where I read it |
| --- | --- | --- |
| `balanceUnboundTransaction` in Midnight.js 5.0.1 packages | **NOT FOUND** | Searched the installed 5.0.1 typings of `@midnight-ntwrk/midnight-js-types`, `midnight-js-contracts`, `midnight-js-utils`, and `midnight-js-protocol`. No hits. |
| `balanceFinalizedTransaction` in Midnight.js 5.0.1 packages | **NOT FOUND** | Same four packages, no hits. |
| `tokenKindsToBalance` in Midnight.js 5.0.1 packages | **NOT FOUND** | Same four packages, no hits. |
| `balanceUnboundTransaction` on the wallet facade | **VERIFIED** | `@midnightntwrk/wallet-sdk-facade@5.0.1` `dist/index.d.ts` lines 860–863. Used in `examples/private-party/src/wallet.ts` lines 151–154. Named in the official DUST-sponsorship guide. |
| `balanceFinalizedTransaction` on the wallet facade | **VERIFIED** | Same typings file, lines 842–846. Used in `examples/private-party/src/wallet.ts` lines 170–173. Named in the official DUST-sponsorship guide. |
| `tokenKindsToBalance` parameter and the values `'shielded'`, `'unshielded'`, `'dust'` | **VERIFIED**, with a **DIFFERENT** type than the shorthand `'shielded' \| 'unshielded' \| 'dust'` | Typings lines 135–136: the parameter type is `'all' \| TokenKind[]`, where `type TokenKind = 'dust' \| 'shielded' \| 'unshielded'`. The three string values are the members of `TokenKind`, used in an array (or replaced by the string `'all'`). Default, from `dist/index.js` lines 1296 and 1343, is `'all'`. |
| Three-argument form `(tx, { shieldedSecretKeys, dustSecretKey }, options)` | **DIFFERENT** from the installed typings | The official API reference and the ledger-8 developer guide still show a secret-keys argument between the transaction and the options. The 2.0.1 typings take two arguments, `(tx, options)`. The examples comment at `wallet.ts` lines 111–113 says the keys come from the seeds the wallet was started with, so balancing no longer takes them. |

## 4. Exact typings I read

From `@midnightntwrk/wallet-sdk-facade@5.0.1` `dist/index.d.ts`:

```
type TokenKind = 'dust' | 'shielded' | 'unshielded';
type TokenKindsToBalance = 'all' | TokenKind[];
```

Those two types are not exported in the typings I read. Callers can still pass the array literals the official guide uses.

```
balanceFinalizedTransaction(tx: FinalizedTx, options: {
    ttl: Date;
    tokenKindsToBalance?: TokenKindsToBalance;
}): Promise<FinalizedTransactionRecipe>;
```

```
balanceUnboundTransaction(tx: UnboundTx, options: {
    ttl: Date;
    tokenKindsToBalance?: TokenKindsToBalance;
}): Promise<UnboundTransactionRecipe>;
```

A third method, not named in the BlackBox Phase 3 paragraph, is also present:

```
balanceUnprovenTransaction(tx: UnprovenTx, options: {
    ttl: Date;
    tokenKindsToBalance?: TokenKindsToBalance;
}): Promise<UnprovenTransactionRecipe>;
```

`FinalizedTx` and `UnboundTx` are handle types from `@midnightntwrk/wallet-sdk-abstractions@3.0.0` (`WalletTransaction.d.ts` lines 222 and 224): `export type UnboundTx = WalletTransaction<'Unbound'>` and `export type FinalizedTx = WalletTransaction<'Finalized'>`. The examples adopt a ledger transaction into a handle with `WalletTransaction.adopt` before calling the facade.

Wallet-side calls a sponsor (and the user, after its own balance) uses, also read in the same typings file:

```
signRecipe(recipe: BalancingRecipe, signSegment: SignSegment): Promise<BalancingRecipe>;
finalizeRecipe(recipe: BalancingRecipe): Promise<FinalizedTx>;
submitTransaction(tx: FinalizedTx): Promise<TransactionIdentifier>;
```

The typings say that paying a fee with DUST may wait up to two minutes for the wallet's DUST trees to reach a recent block, then reject with a `Wallet.Sync` error, and that `validateTransaction` is recommended before a balance or submit call.

## 5. How the official example composes those calls

`examples/private-party/docs/SPONSORSHIP.md` (same git revision) states the split: the user calls `balanceUnboundTransaction` with `tokenKindsToBalance: ['shielded', 'unshielded']`; the sponsor calls `balanceFinalizedTransaction` with `tokenKindsToBalance: ['dust']`. Omit the option and it defaults to `'all'`.

The wrappers in `examples/private-party/src/wallet.ts`:

- User, `balanceOwnValueAndFinalize` (lines 145–155): `this.wallet.balanceUnboundTransaction(WalletTransaction.adopt('Unbound', tx, active), { ttl, tokenKindsToBalance: ['shielded', 'unshielded'] })`, then `signAndFinalize`.
- Sponsor, `addDustFeesAndFinalize` (lines 165–174): `this.wallet.balanceFinalizedTransaction(WalletTransaction.adopt('Finalized', tx, active), { ttl, tokenKindsToBalance: ['dust'] })`, then `signAndFinalize`.

`signAndFinalize` (lines 230–241) calls `this.wallet.signRecipe(recipe, (payload) => this.unshieldedKeystore.signDataAsync(payload))` and then `this.wallet.finalizeRecipe(signed)`. The sponsor submits with `this.wallet.submitTransaction(...)` (`submitTx`, lines 127–132).

The official guide at `https://docs.midnight.network/guides/dust-sponsorship` describes the same wrappers and the same `tokenKindsToBalance` split, and says the user is always the prover so the secret that authenticates the caller never reaches the sponsor. That matches the example and the typings.

## 6. What Phase 3 can build on, and what it cannot

**Can build on (design only until a live run is recorded):** the two-phase flow in `research/blackbox-spec.md` §7 is directionally correct, *if* it is implemented against **Wallet SDK 2.0.1 / `WalletFacade`**, not against the Midnight.js 5.0.1 packages. The user-side prove → `balanceUnboundTransaction` with `['shielded', 'unshielded']` → `signRecipe` → `finalizeRecipe`, and the relay-side `balanceFinalizedTransaction` with `['dust']` → `signRecipe` → `finalizeRecipe` → `submitTransaction`, are present in the installed typings, in the official examples, and in the official DUST-sponsorship guide. The typings also confirm that a `'dust'`-only balance is a supported subset, and that `'all'` is the default self-paying path. The sponsor wallet still needs NIGHT **registered for DUST generation**; this brief does not re-open the DUST registration brief.

**Cannot build on:** calling `balanceUnboundTransaction`, `balanceFinalizedTransaction`, or `tokenKindsToBalance` as Midnight.js 5.0.1 APIs — they are **NOT FOUND** in those packages. Copying the official API-reference (or ledger-8 developer-guide) three-argument form that still passes `{ shieldedSecretKeys, dustSecretKey }` — that form is **DIFFERENT** from the 2.0.1 typings, which take `(tx, options)` only. Treating this brief as a live sponsorship test — nothing was compiled, signed, or submitted.

## 7. Fix list (proposals only)

No app or spec file was edited. Suggested follow-ups for Muse, if she wants the spec to match the typings:

1. **File:** `research/blackbox-spec.md` (DUST sponsorship paragraph under §7). **Replace** the phrase that calls these "Midnight.js API names" with Wallet SDK / `WalletFacade` (barrel `@midnightntwrk/wallet-sdk` 2.0.1, facade 5.0.1).
2. **File:** same paragraph. **State** the two-argument typings, including required `ttl: Date`, and that secret keys are not passed to the balance methods on this version.
3. **File:** same paragraph. **Note** that `tokenKindsToBalance` is `'all' | Array<'dust' | 'shielded' | 'unshielded'>` (unexported in 5.0.1 typings), not the bare union `'shielded' | 'unshielded' | 'dust'`, and that omitting it balances all three kinds.

## NOT verified

- The `examples/private-party` `test:sponsorship` suite, or any other example test.
- Any Preview (testnet), Preprod (testnet), or local-node run, wallet start, proof-server process, or transaction submission.
- Whether a later wallet-sdk release exports `TokenKindsToBalance` or changes the two-argument typings.
- BlackBox Phase 3 product code (it does not exist on this tree) and the abuse-control / rate-limit design in the spec (§8, A5).
- A line-by-line review of every official docs page that still carries ledger 8 pins.

## 8. What I ran on the box

- Installed the pinned npm packages listed in §2 into a scratch directory and read their typings and the facade implementation.
- Read `examples/private-party/docs/SPONSORSHIP.md`, `src/wallet.ts`, and `src/sponsor.ts` at git `953f864`.
- Fetched the three official docs URLs listed in §2.
- Root `npm test` with this brief and its guard test → **275 tests, 275 pass** (269 on `main` after GROK-36, plus 6 new guard tests).

---

Tip the builder — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
