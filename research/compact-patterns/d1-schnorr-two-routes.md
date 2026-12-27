### D1 In-circuit Schnorr/Jubjub verification — two routes

Category: D (crypto primitives) · Status: demonstrated (route A compile-gated; route B cited)

One-line invariant: a signature is verified *inside the proof* against a public key held on the ledger — the network, not the client, rejects a forged or stale attestation.

Compact features (route A — stdlib builtin): `JubjubSchnorrSignature { announcement: JubjubPoint, response: Field }` + `jubjubSchnorrVerify<#N>(msg, sig, pk): Boolean` (assert the result). Route B — witness-assisted module: a `module` file (no pragma/ledger of its own) pulled in with `import "schnorr" prefix Schnorr_;`, using `transientHash`, witness-assisted division, `ecMul`/`ecMulGenerator`/`ecAdd`, and coordinate-wise point comparison.

Canonical example: **Route B (the only one a CI-verified ledger-9 example uses):** `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/schnorr.compact`:16–30 (header: "Schnorr signature verification polyfill for the Jubjub curve… Temporary: to be replaced by a standard-library Schnorr verifier once one ships in a Compact compiler release", "This file is a MODULE, not a contract"), 56–107 (`getSchnorrReduction` witness + `schnorrVerify` with the quotient forgery bound, lines 82–93: "Typing q as Uint<7> is what stops a forgery: as a Field, a prover could pick any cTruncated (any challenge) and solve for a matching q"), imported at `zk-loan.compact:38`. **Route A (stdlib):** the builtin is listed at midnight-docs `docs/compact/standard-library/exports.md:769–786` (asserts the pk is not the identity point; "To actually enforce that a signature is valid in a Compact circuit, use an assert that the result is true").

Code (pattern core — route A, trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// D1 pattern core — ROUTE A (stdlib builtin): minimal contract using
// jubjubSchnorrVerify. Route B (witness-assisted module) is cited in the
// card, not inlined: zk-loan's co-located schnorr.compact module
// (`import "schnorr" prefix Schnorr_;` at zk-loan.compact:38 @ 953f864).
// Signature from midnight-docs docs/compact/standard-library/exports.md:769-786.
export ledger adminKey: JubjubPoint;
export ledger approved: Boolean;

// The signer's key is fixed at deploy; without it no signature can verify.
constructor(pk: JubjubPoint) {
  adminKey = disclose(pk);
}

export circuit attest(userHash: Field, signature: JubjubSchnorrSignature): [] {
  const msg: Vector<1, Field> = [userHash];
  assert(jubjubSchnorrVerify<1>(msg, signature, adminKey), "Invalid attestation signature");
  approved = true;
}
```

Route B (cited, not inlined — from `zk-loan/contract/schnorr.compact:58–107` @ 953f864, module body abridged to the verify circuit's core):

```compact
// (module context: `import "schnorr" prefix Schnorr_;` — zk-loan.compact:38)
// witness-assisted challenge reduction (schnorr.compact:72–96):
//   const [q, cTruncated] = getSchnorrReduction(cFull);   // witness: q, r of cFull / 2^248
//   assert(qd < 115 || (qd == 115 && rd < R_MAX_AT_Q115), "Schnorr quotient out of range");
//   assert(qd * TWO_248 + (rd as Field) == cFull, "Invalid challenge reduction");
// point check (schnorr.compact:99–106):
//   const lhs: JubjubPoint = ecMulGenerator(response);
//   const rhs: JubjubPoint = ecAdd(announcement, ecMul(pk, c));
//   assert(jubjubPointX(lhs) == jubjubPointX(rhs) && jubjubPointY(lhs) == jubjubPointY(rhs),
//          "Invalid attestation signature");
```

Privacy contract: verification is public mechanics — the public key, message hash inputs, and pass/fail are in the proof. The signature itself is a public argument. Privacy in the zk-loan flow comes from *what is not in the message*: scores/income/tenure stay in the witness, only the tier outcome is disclosed (`zk-loan.compact:139–141`).

Documented leaks/traps: **Route choice is a real decision, and upstream has not documented a preference** (outline Q3 — flagged for the Midnight team): the stdlib builtin is listed, but the only CI-verified ledger-9 example uses the module polyfill, whose header itself calls it "Temporary… to be replaced by a standard-library Schnorr verifier once one ships". Until then: follow the example-proven route (B) for attestation-grade checks, or verify route A against the runtime before trusting it in production. Route B traps, from the source: `JubjubPoint` is opaque — compare coordinates via `jubjubPointX/Y`, because "==' on the opaque JubjubPoint compiles to JS reference equality" (schnorr.compact:103–104); `response` must stay a `JubjubScalar` — "casting a Field here would reduce it mod the order and let s + order verify too" (99–100); the challenge must commit to the public key *and* announcement, "not just the message" (40–41). `jubjubSchnorrVerify` rejects the identity public key by construction (exports.md:774) — a deployed identity key makes every signature "valid".

Verified: route A core compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T08:02:22Z (offline, `--skip-zk`): exit 0 (first attempt failed on generic inference for `jubjubSchnorrVerify` — the explicit `<1>` argument fixed it). Route B module: not re-gated here; its canonical home is the CI-verified zk-loan example.

Corrected 2026-12-26 (CLAUDE-PLAY-3): the core never set `adminKey`, so no signature could ever verify; it is now a constructor argument. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
