### A6 Structs + nominal `new type`

Category: A · Status: demonstrated

One-line invariant: named composite types (`struct` / `enum`) and nominal aliases (`new type`) give the circuit compiler-checked shape and role safety over raw `Bytes` — a user key cannot be assigned where an admin key field is expected, and the compiler stops it before any proof exists.

Compact features: `struct`, `enum`, `new type` (nominal aliases), `Map<K,V>` ledger state, `persistentHash` with a domain-separator tuple. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/zk-loan.compact` lines 46–71 (`LoanStatus` enum 46–51, `LoanApplication` 53–57, non-exported `Applicant` 59–65, the three nominal key types 67–71) and lines 114–122 (`deriveAdminPublicKey`).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// A6 pattern core: struct + nominal `new type` (trimmed from
// zk-loan.compact @ 953f864: LoanApplication 53-57, Applicant 61-65,
// new types 67-71, deriveAdminPublicKey 117-121).
export enum LoanStatus {
    Approved,
    Rejected
}

export struct LoanApplication {
    authorizedAmount: Uint<16>;
    status: LoanStatus;
}

// Not exported: stays internal, witness -> circuit only (zk-loan:59-65).
struct Applicant {
    creditScore: Uint<16>;
    monthlyIncome: Uint<16>;
}

// Distinct nominal types over Bytes<32>: a user key cannot be passed where
// an admin key is expected (and vice versa) without an explicit cast
// (zk-loan:67-71).
export new type UserSecretKey = Bytes<32>;
export new type UserPublicKey = Bytes<32>;
export new type AdminPublicKey = Bytes<32>;

export ledger loans: Map<Bytes<32>, LoanApplication>;
export ledger contractAdmin: AdminPublicKey;

export pure circuit deriveAdminPublicKey(sk: UserSecretKey): AdminPublicKey {
    return persistentHash<[Bytes<18>, UserSecretKey]>(["zkloan:admin:pk:v1", sk]) as AdminPublicKey;
}

export pure circuit scoreOf(a: Applicant): Uint<16> {
    return a.creditScore;
}

export circuit recordLoan(user: Bytes<32>, amount: Uint<16>): [] {
    const loan = LoanApplication { authorizedAmount: amount, status: LoanStatus.Approved };
    loans.insert(disclose(user), disclose(loan));
}

export circuit setAdmin(sk: UserSecretKey): [] {
    contractAdmin = disclose(deriveAdminPublicKey(sk));
}
```

Negative gate (same session, same toolchain) — a `UserPublicKey` assigned to the `AdminPublicKey` ledger field:

```
Exception: a6-struct-nominal-NEGATIVE.compact line 12 char 19:
  expected right-hand side of = to have type AdminPublicKey but received UserPublicKey
```

Privacy contract: private: the secret keys (they flow witness → pure derivation and are never written to state) · proven publicly: — · on the public ledger: the derived public keys and exactly the struct fields a circuit discloses — the canonical keeps the per-loan ledger record to two fields, "The only per-loan data that ever reaches the ledger" (zk-loan:53).

Documented leaks/traps: (1) Nominal typing is compile-time discipline, not a mechanism — a deliberate `as` cast defeats it (the canonical uses `as Bytes<32>` casts to move keys between maps, zk-loan:133, 290–291). (2) "Not exported" on a struct controls the generated TypeScript surface, not the prover's memory: the `Applicant` profile still flows through the proof — it just never reaches the ledger (zk-loan:59–60). (3) The domain-separator string in the hash tuple ("zkloan:admin:pk:v1") keeps role derivations from colliding for the same secret (zk-loan:103–104, 114–116); two roles derived from one secret without distinct separators would be indistinguishable. (4) WARNING: this core shows types only. Anyone can call `setAdmin` and `recordLoan`; use E7 for a role that only its holder can pass on.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:43Z (offline, `--skip-zk`): exit 0. Negative variant (nominal mismatch) on 2026-11-28T23:17:46Z: exit 255 with the type error above, as designed.

Corrected 2026-12-26 (CLAUDE-PLAY-3): added the missing-access-check warning. The code is unchanged.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
