### B5 `transientHash`: in-proof, per-instance binding

Category: B · Status: demonstrated

One-line invariant: `transientHash` is the cheap in-circuit hash (BLS12-381 scalar field), whose output may change between network upgrades, so it is not for stored state — the canonical way to bind a signature to exactly ONE identity inside the circuit, so an attestation issued to someone else fails verification (anti-replay).

Compact features: `transientHash<T>` vs `persistentHash` (stdlib — [exports](https://docs.midnight.network/compact/standard-library/exports.md)), `jubjubSchnorrVerify<n>`, witness tuples.

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/zk-loan.compact` lines 128–143 (the anti-replay binding: comment 135–136, hash 137) and lines 168–208 (the signed message the provider signs off-chain, 179–190); field-width note in `schnorr.compact` line 75 ("transientHash returns values in BLS12-381's scalar field (~2^255)").

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// B5 pattern core: transientHash in-proof binding (zk-loan anti-replay,
// zk-loan.compact:128-143, 179-190 @ 953f864). The signed message binds the
// claim to ONE identity: a signature issued to someone else fails
// verification (zk-loan:135-136).
export ledger providerPk: JubjubPoint;

witness getUserSecretKey(): Bytes<32>;
witness getClaimWitness(): [Uint<16>, JubjubSchnorrSignature];

export pure circuit userPkOf(sk: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "b5:user:pk:"), sk]);
}

// The provider key is fixed at deploy; without it no signature can verify.
constructor(pk: JubjubPoint) {
    providerPk = disclose(pk);
}

export circuit submitClaim(): Uint<16> {
    const pubKey = userPkOf(getUserSecretKey());
    // The derived key is derived from witness data and leaves the circuit,
    // so it must be disclosed (zk-loan:129-131).
    const disclosedPubKey = disclose(pubKey);
    // Ephemeral per-proof binding: transientHash, not persistentHash
    // (zk-loan:137; stdlib: "not guaranteed to persist between upgrades…
    // can be used for consistency checks").
    const userPubKeyHash = transientHash<Bytes<32>>(disclosedPubKey);
    const [claim, signature] = getClaimWitness();
    // Must match, element for element, what the provider signed off-chain
    // (zk-loan:179-190).
    const msg: Vector<2, Field> = [claim as Field, userPubKeyHash];
    assert(jubjubSchnorrVerify<2>(msg, signature, providerPk), "Invalid attestation signature");
    return disclose(claim);
}
```

Privacy contract: private: the user's secret key (witness-only; only its `persistentHash` image is disclosed) and the claim value before the final `disclose` · proven publicly: that a registered `providerPk` signed exactly `[claim, transientHash(identity)]` · on the public ledger: the disclosed identity hash and the claim — never the secret, never the claim's origin beyond its content.

Documented leaks/traps: (1) **transient vs persistent**: a `transientHash` value is not guaranteed to persist between contract upgrades — use it for in-proof consistency checks only (the stdlib's own phrasing, quoted at zk-loan:137's source); the canonical keeps the *persisted* identity key on `persistentHash` (zk-loan:105–112) and the ephemeral binding on `transientHash` (zk-loan:137). Storing a transient value as cross-transaction state is the bug this split exists to prevent. (2) The binding works only if the signed message contains the hash element-for-element (zk-loan:179–186: "Must match, element for element, what the provider signed off-chain") — sign the key instead of its transient hash and the anti-replay protection is void. (3) The hash lands in the BLS12-381 scalar field (~2^255), not 256 bits (schnorr.compact:75) — comparisons and `Vector<_, Field>` packing must go through the `Field` conversion, as in the core's `claim as Field`. (4) This core verifies with the stdlib builtin `jubjubSchnorrVerify`; the canonical uses the co-located `schnorr.compact` module (route B, zk-loan:38, 190) — see D1 for the two-route note. (5) `transientHash` is deterministic: the same input always gives the same output, so publishing it links every use, and a guessable input can be found by trying values.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:49Z (offline, `--skip-zk`): exit 0.

Corrected 2026-12-26 (CLAUDE-PLAY-3): the core never set `providerPk`, so no signature could ever verify; it is now a constructor argument. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
