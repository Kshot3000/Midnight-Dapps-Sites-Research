### B8 ownPublicKey(): routing destination, never an authorizer

Category: B · Status: demonstrated

One-line invariant: ownPublicKey() may name the DESTINATION of an output, but must never be the basis of an authorization check — authorization is bound to a witness-derived key (B7), and the prover-claimed public key carries no cryptographic binding to the transaction signer.

Compact features: `ownPublicKey()`, `Either` wrapping (`left<ZswapCoinPublicKey, ContractAddress>(...)`), `sendImmediateShielded`, `disclose`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/chips.compact` lines 262–273 (the `burn` circuit refunds change to `ownPublicKey()`), 350–357 (`requireHouse` does the real authorization), 336–339 (the MIP-0011 rule in a comment).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// B8 pattern core: ownPublicKey() used ONLY as a routing destination after
// independent authorization (trimmed from chips.compact burn 262-273 @
// 953f864 + requireHouse 350-357). The MIP-0011 rule: implementations MUST
// NOT *authenticate* with ownPublicKey() (chips.compact:336-339); using it as
// a refund destination is a different thing and is fine (chips.compact:262-269).
export sealed ledger theHouse: Bytes<32>;

witness localSecretKey(): Bytes<32>;

circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "b8:pk:"), _secret]);
}

constructor() {
    theHouse = disclose(getDappPublicKey(localSecretKey()));
}

export circuit refund(coin: ShieldedCoinInfo, amount: Uint<128>): [] {
    // AUTHORIZATION via the derived key (B7) — the check the proof binds:
    assert(getDappPublicKey(localSecretKey()) == theHouse, "Only the house");
    assert(disclose(amount) <= disclose(coin.value), "Amount exceeds coin value");
    receiveShielded(disclose(coin));
    // ownPublicKey() as DESTINATION only: nothing is authorized by it, and the
    // caller is already authenticated above (chips.compact:262-269).
    sendImmediateShielded(
        disclose(coin),
        left<ZswapCoinPublicKey, ContractAddress>(ownPublicKey()),
        disclose(amount)
    );
}
```

Privacy contract: private: the house secret (witness-only, never written) · proven publicly: that the prover knows the preimage of the house's derived key · on the public ledger: the house pseudonym and the tx's outputs — the refund destination is the caller's own public key, a routing choice, not a credential.

Documented leaks/traps: (1) `ownPublicKey()` is a prover-claimed value — zk-loan:29–31: "it returns a prover-claimed value with no cryptographic binding to the transaction signer, so any assertion that depends on it is bypassable"; `assert(ownPublicKey() == theRole)` authorizes whoever calls. (2) The refund flow is safe only because authorization already completed via the witness-derived key (chips:350–357): drop that line and the refund is open to anyone. (3) MIP-0011 says implementations MUST NOT authenticate with `ownPublicKey()` (chips:336–339) — it does not forbid it as an OUTPUT destination, which is exactly what chips does at 262–269. (4) `ownPublicKey()` as a destination is the caller's wallet, not the contract's: the contract cannot spend what lands there — that is the point of a refund.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:24Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

