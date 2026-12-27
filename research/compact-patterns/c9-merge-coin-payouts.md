### C9 mergeCoin: unlinkable payouts

Category: C · Status: demonstrated

One-line invariant: `mergeCoin` derives the merged coin's nonce from its FIRST input only — pass the player's secret escrow coin first and the payout inherits a nonce no observer can recompute; merging the other way round derives it from public state.

Compact features: `mergeCoin`, `QualifiedShieldedCoinInfo` literal, `sendShielded`, `witness` escrow replay. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/roulette.compact` lines 193–233 (`claimMatch`: the nonce-derivation note 195–198, the merge 204–208, the full-value payout 229–230, the pool removal 232–233).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C9 pattern core: mergeCoin payout unlinkability (trimmed from
// roulette.compact:193-233 @ 953f864). mergeCoin derives the merged coin's
// nonce from its FIRST input only (roulette.compact:195-198): passing the
// player's secret escrow coin first means the payout inherits a nonce nobody
// can recompute; merging the other way round would derive it from a nonce in
// public state.
export ledger pool: Map<Bytes<32>, QualifiedShieldedCoinInfo>;

witness escrowedCoin(): QualifiedShieldedCoinInfo;

export circuit depositMatch(coin: ShieldedCoinInfo): [] {
    receiveShielded(disclose(coin));
    pool.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
}

export circuit claimPayout(matchKey: Bytes<32>): [] {
    // The escrowed coin is replayed from the player's private state — the
    // contract cannot look it up: that is the point (roulette.compact:80-82).
    const coin = escrowedCoin();
    assert(pool.member(disclose(matchKey)), "Match coin not available");
    const match = pool.lookup(disclose(matchKey));
    // FIRST input = the secret escrow coin: the payout nonce is non-recomputable.
    const merged = mergeCoin(disclose(coin), match);
    const mergedQ = QualifiedShieldedCoinInfo {
        nonce: merged.nonce,
        color: merged.color,
        value: merged.value,
        mt_index: 0 as Uint<64>
    };
    sendShielded(
        mergedQ,
        left<ZswapCoinPublicKey, ContractAddress>(ownPublicKey()),
        merged.value as Uint<128>
    );
    pool.remove(disclose(matchKey));
}
```

Privacy contract: private: the player's escrow coin + salt (witness; C13) · proven publicly: that the prover can spend the escrow coin · on the public ledger: only the payout output — the merged coin's metadata, whose nonce is precisely the non-recomputable part.

Documented leaks/traps: (1) ORDER matters: `mergeCoin(public, secret)` leaks — the payout nonce would be f(public coin nonce), and anyone watching the pool can recompute which payout belongs to which bet. (2) The payout is the full merged value (roulette:229–230): a partial payout would need a change path. (3) The escrowed coin is replayed from the player's private state — the contract never stores it (roulette:80–82; C13); if the client loses it, the bet is unrecoverable. (4) WARNING: this core has no check that the caller won: anyone who replays an escrowed coin can claim any match coin in the pool. The win condition belongs in `claimPayout` before the merge.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:29Z (offline, `--skip-zk`): exit 0.

Corrected 2026-12-26 (CLAUDE-PLAY-3): added the missing-access-check warning. The code is unchanged.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

