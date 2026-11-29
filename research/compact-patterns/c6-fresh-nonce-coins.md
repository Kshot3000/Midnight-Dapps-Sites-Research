### C6 Fresh-nonce contract coins: the circuit sees no identity

Category: C · Status: demonstrated

One-line invariant: the coin handed to the contract is one the client minted FRESH for this call (a fresh random nonce) — not one from the sender's wallet — so the circuit uses no witness and records no identity.

Compact features: `ShieldedCoinInfo` as a plain circuit argument (no witness), `receiveShielded`, nonce-keyed `Map`, `disclose`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/private-tip-jar/contract/private-tip-jar.compact` lines 13–15 (the header comment explaining the flow: `coin` is not from the tipper's wallet — it describes a NEW coin this transaction creates), 85–115 (`tip`).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C6 pattern core: the fresh-nonce contract coin (trimmed from
// private-tip-jar.compact:85-115 @ 953f864). `coin` is NOT from the tipper's
// wallet: the client invents it with a fresh random nonce
// (createShieldedCoinInfo) and the wallet pays for it — the circuit uses no
// witness and records no identity at all (tip-jar:13-15).
export sealed ledger tipColor: Bytes<32>;
export ledger pot: Map<Bytes<32>, QualifiedShieldedCoinInfo>;

constructor(acceptedColor: Bytes<32>) {
    tipColor = disclose(acceptedColor);
}

export circuit tip(coin: ShieldedCoinInfo): [] {
    assert(coin.color == tipColor, "Tips must be paid in the jar's token");
    assert(coin.value > 0, "A tip must be worth something");
    // The tipper picks the nonce and the pot key is public: without this guard
    // a reused nonce with a different value would overwrite the entry and
    // strand its coin in the contract for good (tip-jar:96-99).
    assert(!pot.member(disclose(coin.nonce)), "A tip with that nonce is already in the jar");
    receiveShielded(disclose(coin));
    pot.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
}
```

Privacy contract: private: the tipper's identity — nothing about it enters the circuit · proven publicly: nothing · on the public ledger: the coin metadata; the nonce is fresh and random, not a wallet UTXO, so it links to no prior behavior.

Documented leaks/traps: (1) The tipper picks the nonce: a reused nonce with a different value would overwrite the pot entry and strand the coin — hence the `pot.member` guard (tip-jar:96–99; C7). (2) `createShieldedCoinInfo` is a client-side helper (Midnight.js / wallet): the contract only ever sees the resulting `ShieldedCoinInfo`. (3) Network timing correlation is the only residual link — the protocol provides no stronger one; the fresh nonce is what keeps one tipper unlinkable across tips.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:27Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

