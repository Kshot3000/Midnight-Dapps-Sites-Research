### E7 Role rotation: hand a role to a derived public key

Category: E · Status: demonstrated

One-line invariant: an admin role held as a derived public key rotates by proving knowledge of the current secret and naming the next derived public key as a public argument — no secret ever crosses between the parties, and the whole rotation is one equality assert plus one ledger write.

Compact features: nominal key types (`export new type`, A6), `pure circuit` derivation (exported to the generated TypeScript for off-chain use), witness-held secret, the equality-against-ledger assert (B7 family).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/zk-loan.compact` lines 266–273 (`rotateAdmin`), 114–122 (`deriveAdminPublicKey`), 73–78 (constructor pins the deployer's derived key — "Rotatable via `rotateAdmin`", zk-loan:87–88).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// E7 pattern core: role rotation (trimmed from zk-loan rotateAdmin,
// zk-loan.compact:266-273, 114-121 @ 953f864). Hand the role to a PUBLIC
// derived key the next admin already controls (they compute it off-chain
// with the pure derivation); no secret ever leaves either party.
export new type AdminPublicKey = Bytes<32>;
export new type AdminSecretKey = Bytes<32>;

// Derived admin public key. Rotatable via `rotateAdmin` (zk-loan:87-88).
export ledger contractAdmin: AdminPublicKey;

witness getAdminSecret(): AdminSecretKey;

// Admin identity, no PIN binding — stable across the admin's rotations
// (zk-loan:114-121). Nominal key types in the hash tuple (a bare
// `Bytes<32>` in the final slot of a tuple type is a parse error in
// compactc 0.36.1 — tested 2026-11-28 in the earlier gate run: e7's first
// attempt with a bare `Bytes<32>` slot failed to parse).
export pure circuit deriveAdminPublicKey(sk: AdminSecretKey): AdminPublicKey {
    return persistentHash<[Bytes<18>, AdminSecretKey]>(["zkloan:admin:pk:v1", sk]) as AdminPublicKey;
}

// The deployer is the first admin. Without this the role belongs to nobody
// and can never be rotated.
constructor() {
    contractAdmin = disclose(deriveAdminPublicKey(getAdminSecret()));
}

export circuit rotateAdmin(newAdmin: AdminPublicKey): [] {
    // The caller proves they hold the current admin secret; the equality is
    // all that matters — the secret never leaves the prover (zk-loan:266-273).
    assert(contractAdmin == deriveAdminPublicKey(getAdminSecret()), "Only admin can rotate admin role");
    contractAdmin = disclose(newAdmin);
}
```

Privacy contract: private: both parties' secrets (witness-only, never written) · proven publicly: that the rotating party knows the preimage of the current role key · on the public ledger: the new derived role key — observers see the handoff happened (old→new keys are both public), not who signed.

Documented leaks/traps: (1) The next admin must pre-compute their own derived public key off-chain ("they compute it off-chain with `pureCircuits.deriveAdminPublicKey`", zk-loan:267–269) — naming a key nobody controls orphans the role; the only recovery is another `rotateAdmin`, which itself needs the orphaned secret. There is no social-recovery path in the pattern. (2) Nominal typing in the hash tuple is load-bearing: a bare `Bytes<32>` in the final slot of the tuple type is a parse error in compactc 0.36.1 (tested this session — e7 gate attempt 2); the nominal `AdminSecretKey` type is what makes `[Bytes<18>, AdminSecretKey]` parse. (3) Rotation is public state — the ledger records exactly when the key changed and to what; chain-linkage of the two derived keys is visible (same role, successive keys), even though the secrets are not. (4) The assert style is the B7 family: the role is bound to the proof, not the signer — a wallet address never participates.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:53Z (offline, `--skip-zk`): exit 0. Same-day record from the earlier gate run: a bare `Bytes<32>` in the tuple type failed to parse (see trap 2) — the nominal-typed form is the one that passes.

Corrected 2026-12-26 (CLAUDE-PLAY-3): the core never set a first admin, so nobody could ever rotate the role. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
