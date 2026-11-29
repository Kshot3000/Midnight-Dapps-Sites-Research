### C7 insertCoin: the pot map that makes coins spendable later

Category: C · Status: demonstrated

One-line invariant: to spend a contract-held coin in a LATER transaction, the contract must record it with `insertCoin` — which fills in the commitment-tree index (`mt_index`) the ledger assigns at landing — and spend it with `sendShielded` against that recorded copy.

Compact features: `Map<Bytes<32>, QualifiedShieldedCoinInfo>`, `insertCoin` / `remove` / `lookup`, `sendShielded`, `pure` helper circuit, `disclose`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/private-tip-jar/contract/private-tip-jar.compact` — the pot map + `ownerKey` (47–83), `tip` (91–115, the tree-index note 107–109), `withdraw` (117–141: owner check 120–122, the `mt_index` spend 128–130, `ownPublicKey` routing 132–134).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C7 pattern core: insertCoin + the pot map — the Merkle index is recorded so
// the coin is spendable later (trimmed from private-tip-jar.compact:47-65,
// 79-83, 91-141 @ 953f864). insertCoin fills in the commitment-tree index the
// ledger assigns when the transaction lands (tip-jar:107-109) — that is what
// makes the later sendShielded possible (tip-jar:128-130).
export sealed ledger owner: Bytes<32>;
export ledger pot: Map<Bytes<32>, QualifiedShieldedCoinInfo>;

witness ownerSecretKey(): Bytes<32>;

// Domain-separated owner key, pure so a UI can compute it off chain
// (tip-jar:75-83).
export pure circuit ownerKey(sk: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "private-tip-jar:owner:"), sk]);
}

constructor() {
    owner = disclose(ownerKey(ownerSecretKey()));
}

export circuit tip(coin: ShieldedCoinInfo): [] {
    assert(coin.value > 0, "A tip must be worth something");
    assert(!pot.member(disclose(coin.nonce)), "A tip with that nonce is already in the jar");
    receiveShielded(disclose(coin));
    // insertCoin records the coin as a QualifiedShieldedCoinInfo with the
    // tree index the ledger assigns when this transaction lands.
    pot.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
}

export circuit withdraw(tipKey: Bytes<32>): [] {
    // Ownership is proven by knowing the secret behind `owner` (tip-jar:120-122).
    assert(ownerKey(ownerSecretKey()) == owner, "Only the owner can withdraw");
    const key = disclose(tipKey);
    assert(pot.member(key), "No such tip in the jar");
    // `pot` holds the coin WITH the mt_index the ledger assigned when the tip
    // landed — that is what sendShielded spends against.
    const coin = pot.lookup(key);
    // ownPublicKey() here is a ROUTING destination only — the owner check
    // above did the authorizing (tip-jar:132-134; see B8).
    sendShielded(coin, left<ZswapCoinPublicKey, ContractAddress>(ownPublicKey()), coin.value);
    pot.remove(key);
}
```

Privacy contract: private: the owner's secret (witness) · proven publicly: that the prover knows the preimage of the owner key · on the public ledger: the whole pot — every coin with its metadata; the owner's identity is a pseudonym (B7 family).

Documented leaks/traps: (1) `insertCoin` is mandatory: a coin received but not recorded has no `mt_index` and cannot be spent later — it is stranded in the contract (the chips treasury, C11, is the positive form of this). (2) Withdrawal publishes the owner's pseudonym in the output (`ownPublicKey` routing — B8): the owner's pseudonym links to the tip's nonce from that point on. (3) Overwrite guard: a reused nonce with a different value overwrites the entry and strands the coin (tip-jar:96–99). (4) The `mt_index` is assigned at landing: the recorded `QualifiedShieldedCoinInfo` is only spendable after the transaction has landed.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:28Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

