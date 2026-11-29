### E10 Cross-contract identity + the C2C gap

Category: E · Status: demonstrated

One-line invariant: the same dApp-key derivation (same domain prefix) in two contracts makes one secret produce the same pseudonym in both — the operator is linkable across contracts BY DESIGN — and a shielded coin addressed to a DIFFERENT contract is rejected by the node until C2C calls land (the documented protocol gap; mint-to-self is the only contract-recipient arm that works today).

Compact features: shared `persistentHash` derivation across contracts, `sealed ledger` role slot, `mintShieldedToken` to `kernel.self()`, `Map.insertCoin`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/chips.compact` — `getDappPublicKey` 369–371 (with the comment "matches getDappPublicKey in roulette.compact so the same secret produces the same dapp pubkey across both contracts"), `theHouse` 76–77, the C2C note 280–282, mint-to-self 283–301.

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// E10 pattern core: cross-contract identity + the C2C gap (trimmed from
// chips.compact @ 953f864: theHouse 76-77, getDappPublicKey 369-371,
// mintToTreasury 283-301 with the C2C note 280-282). The SAME derivation
// (same prefix) is used in chips AND roulette — one secret produces the same
// dapp key in both contracts, so the operator is linkable across them BY
// DESIGN (chips.compact:369-370: "matches getDappPublicKey in
// roulette.compact so the same secret produces the same dapp pubkey across
// both contracts").
export sealed ledger theHouse: Bytes<32>;
export sealed ledger _domain: Bytes<32>;
export ledger _treasury: Map<Bytes<32>, QualifiedShieldedCoinInfo>;

witness localSecretKey(): Bytes<32>;

constructor(domain_: Bytes<32>) {
    _domain = disclose(domain_);
    theHouse = disclose(getDappPublicKey(localSecretKey()));
}

circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    // The cross-contract identity link: identical to roulette.compact:335-339.
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "roulette:pk:"), _secret]);
}

circuit requireHouse(): [] {
    const _sk = localSecretKey();
    assert(getDappPublicKey(_sk) == theHouse, "Only the house can do that");
}

export circuit mintToTreasury(amount: Uint<64>, nonce: Bytes<32>): [] {
    requireHouse();
    assert(disclose(amount) > 0, "Mint amount must be positive");
    // Mint-to-self: the only contract-recipient arm that works today. A coin
    // addressed to a DIFFERENT contract is rejected by the node until C2C
    // calls land (chips.compact:280-282) — the documented protocol gap this
    // card records.
    const coin = mintShieldedToken(
        _domain,
        disclose(amount),
        disclose(nonce),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
    _treasury.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
}
```

Privacy contract: private: the operator's secret · proven publicly: the operator's preimage (`requireHouse`) · on the public ledger: the SAME house pseudonym in both contracts (the deliberate link), and the mints.

Documented leaks/traps: (1) The cross-contract link is intentional (chips:369–370) — for a house/operator role, linkability is the FEATURE (one accountable operator); player-facing pseudonyms must NOT share a prefix across dApps (B7). (2) The C2C gap: `mintShieldedToken` to another contract's address = node-level rejection (chips:280–282) — multi-contract shielded flows must route mint-to-self; there is no cross-contract shielded transfer primitive today. (3) Until C2C lands, "contract A issues to contract B" is unbuildable in shielded form — unshielded (C14) is the only cross-contract public path.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:34Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

