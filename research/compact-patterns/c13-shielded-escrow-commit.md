### C13 Shielded escrow: commit-only storage

Category: C · Status: demonstrated

One-line invariant: an escrowed bet is stored only as a `persistentCommit` over [nonce, color, value] with a player-held salt — no coin nonce ever reaches public state, and the coin itself is replayed from the player's private state at claim time.

Compact features: `persistentCommit<Vector<3, Bytes<32>>>` with a witness salt, `receiveShielded`, `witness` coin replay, `QualifiedShieldedCoinInfo` literal. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/roulette.compact` — the `escrowSalt`/`escrowedCoin` witnesses (79–82), `escrowCommit` (115–123, the mt_index-excluded note 115–116), the `bet` circuit (147–175, the no-`insertCoin` note 164–171).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C13 pattern core: shielded escrow — commit-only storage (trimmed from
// roulette.compact @ 953f864: escrowSalt/escrowedCoin 79-82, escrowCommit
// 115-123, betColor 147-175). The escrowed bet is stored only as a
// persistentCommit over [nonce, color, value] with a player-held salt — no
// coin nonce ever reaches public state, and the coin itself is replayed from
// the player's private state at claim time.
export ledger betCommits: Map<Bytes<32>, Bytes<32>>;
export ledger betValues: Map<Bytes<32>, Uint<64>>;

witness localSecretKey(): Bytes<32>;
// The salt is held by the player, never the contract (roulette.compact:79).
witness escrowSalt(): Bytes<32>;

circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "roulette:pk:"), _secret]);
}

// Bind an escrowed coin to a player-held salt. mt_index is deliberately left
// out: it is assigned when the transaction lands, so it is not known here and
// would make the commitment impossible to reopen (roulette.compact:115-116).
circuit escrowCommit(coin: QualifiedShieldedCoinInfo, salt: Bytes<32>): Bytes<32> {
    return persistentCommit<Vector<3, Bytes<32>>>(
        [coin.nonce, coin.color, coin.value as Bytes<32>],
        salt
    );
}

export circuit bet(coin: ShieldedCoinInfo): [] {
    const player = disclose(getDappPublicKey(localSecretKey()));
    assert(!betCommits.member(player), "Already placed a bet this round");
    // The coin enters contract custody via receiveShielded, but NOTHING that
    // identifies it reaches the chain — only the commitment the player can
    // reopen later. Note there is NO insertCoin call here: the payout in the
    // claim path is derived from this coin's nonce, so publishing it would let
    // anyone confirm which wallet was paid (roulette.compact:164-171).
    receiveShielded(disclose(coin));
    const q = QualifiedShieldedCoinInfo {
        nonce: coin.nonce,
        color: coin.color,
        value: coin.value,
        mt_index: 0 as Uint<64>
    };
    betCommits.insert(player, disclose(escrowCommit(q, escrowSalt())));
    betValues.insert(player, disclose(coin.value) as Uint<64>);
}
```

Privacy contract: private: the player's secret; the escrowed coin; the salt · proven publicly: (at claim) that the prover can reopen the commitment · on the public ledger: only the commitment hash + the bet amount.

Documented leaks/traps: (1) `mt_index` must be EXCLUDED from the commitment (roulette:115–116): it is assigned when the transaction lands — include it and the commitment cannot be reopened. (2) There is NO `insertCoin` for the bet coin (roulette:164–171): the payout is derived from that coin's nonce (C9), and publishing it would let anyone confirm which wallet was paid. (3) The salt is held by the player (roulette:79): the contract never sees it; a lost salt = an unreclaimable bet. (4) The escrowed coin must be persisted by the player's client (C9, trap 3): the contract holds only the commitment.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:32Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

