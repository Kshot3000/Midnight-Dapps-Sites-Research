### D6 Hashing suite: keccak256, sha512, hashToCurve

Category: D (crypto primitives) · Status: demonstrated (gap closed: none of the 12 CI-verified examples uses these)

One-line invariant: the standard library ships native-circuit hashes — `keccak256` (→ `Bytes<32>`), `sha512` (→ `Bytes<64>`), and `hashToCurve` (arbitrary `T` → `JubjubPoint` with unknown discrete log) — callable directly from any circuit once the standard library is imported.

Compact features: `keccak256<T>(value: T): Bytes<32>`, `sha512<T>(value: T): Bytes<64>`, `hashToCurve<T>(value: T): JubjubPoint` — all native circuits; explicit generic argument at the call site.

Canonical example: no CI-verified example uses them (gap noted in the outline). Signatures verified from the standard-library docs source: midnight-docs `docs/compact/standard-library/exports.md:529–538` (`keccak256` — "This is a native circuit"), `540–549` (`sha512` — "This is a native circuit"), `752–767` (`hashToCurve` — "maps arbitrary types to JubjubPoints. Outputs are guaranteed to have unknown discrete logarithm with respect to the group base, and any other output, but are not guaranteed to be unique").

Code (pattern core — trimmed to compile standalone; this is the first compile check of the suite):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// D6 pattern core: the stdlib hashing suite — native circuits for
// keccak256 (-> Bytes<32>), sha512 (-> Bytes<64>), and hashToCurve
// (arbitrary T -> JubjubPoint with unknown discrete log). Signatures from
// midnight-docs docs/compact/standard-library/exports.md:529-549 (keccak256,
// sha512) and 752-767 (hashToCurve). Gap note: none of the 12 CI-verified
// examples uses these yet — this core is the first compile check.
export ledger k: Bytes<32>;
export ledger s: Bytes<64>;
export ledger p: JubjubPoint;

export circuit run(v: Bytes<32>): [] {
  k = disclose(keccak256<Bytes<32>>(v));
  s = disclose(sha512<Bytes<32>>(v));
  p = disclose(hashToCurve<Bytes<32>>(v));
}
```

Privacy contract: the inputs and outputs of a hashing circuit are exactly what you disclose — a hash of a secret argument is a commitment-style trapdoor-free one-way mapping, but the *argument itself* must be a witness (or the circuit will not compile with a public argument you don't intend to publish). `hashToCurve`'s unknown-discrete-log output is the building block for domain-separated points (e.g. derived keys) — the guarantee is cryptographic, not a privacy boundary.

Documented leaks/traps: `hashToCurve` outputs "are not guaranteed to be unique (a given input can be proven correct for multiple outputs)" (exports.md:759–760) — do not use it as a bijective commitment; use `persistentHash`/`persistentCommit` (B1/B4) for binding values. Native circuits still cost gate depth: three hashes in one circuit is fine (this core), but a loop of hashes is where budgets bite (A9). The generic argument is required at the call site (`keccak256<Bytes<32>>(v)` — the un-inferred call fails with "no compatible function… supplied generic values <>" in this wave's first gate run).

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T08:02:24Z (offline, `--skip-zk`): exit 0 (after adding explicit generic arguments; first attempt exited 255 on all three calls).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
