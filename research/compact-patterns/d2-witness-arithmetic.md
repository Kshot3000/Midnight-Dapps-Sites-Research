### D2 Witness-assisted heavy arithmetic

Category: D (crypto primitives) · Status: demonstrated

One-line invariant: an expensive computation (division, a field reduction) is delegated to the off-chain witness; the circuit never computes it — it only re-derives and range-checks the result, so in-circuit cost is one multiplication and a couple of asserts.

Compact features: `witness` callbacks returning tuples (`[Uint<64>, Uint<64>]`), destructuring `const [quo, rem] = …`, in-proof integer identity checks (`quo * num2 + rem == num1`), and the typed-quotient forgery bound (the schnorr.compact refinement: `Uint<7>` on the quotient makes the decomposition unique over the integers).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/calculator/contract/calculator.compact`:21–33 (`witness divMod(num1: Uint<16>, num2: Uint<16>): [Uint<16>, Uint<16>];` + `divide` with `assert(rem < num2 && quo * num2 + rem == num1, "incorrect division")`) and `examples/zk-loan/contract/schnorr.compact`:50–96 (the production-grade variant: "Division is cheap off-chain and expensive in-circuit; the circuit only CHECKS the result", lines 52–53).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;

// D2 pattern core: witness-assisted arithmetic — the off-chain witness
// performs the expensive division; the circuit only range-checks and
// re-derives. Trimmed from calculator.compact:1-6, 21-33 @ 953f864
// (divMod + the ledger-write result field; note the circuit is NOT pure —
// a witness call makes a circuit impure by compiler rule).
// The heavier canonical form is zk-loan's schnorr.compact:50-96
// (getSchnorrReduction: witness gives quotient/remainder of
// challengeHash / 2^248; Uint<7> typing of the quotient is what stops a
// forged challenge — see the card for the forgery argument).
export ledger result: Uint<64>;

witness divMod(num1: Uint<64>, num2: Uint<64>): [Uint<64>, Uint<64>];

export circuit divide(num1: Uint<64>, num2: Uint<64>): [] {
  const [quo, rem] = divMod(num1, num2);
  assert(rem < num2 && quo * num2 + rem == num1, "incorrect division");
  result = disclose(quo);
}
```

Privacy contract: none by itself — both operands and the result are public arguments/writes (the calculator pattern). In zk-loan the same technique runs on *sealed* inputs, so only the checked outcome (the truncated challenge) is proven and the intermediate field elements stay hidden.

Documented leaks/traps: a witness is untrusted by default — the assert is the whole security. The identity `quo * num2 + rem == num1` holds over the field, so for reductions *mod a prime* you need the schnorr refinement: type the quotient `Uint<7>` (range-bounded) and bound the remainder, "so the check holds over the integers rather than modulo the field prime" (schnorr.compact:52–55); "With a plain q < 116, about 0.06% of challenge hashes had two accepted (q, r) pairs" (87–89). An **exported** `pure` circuit may not call a witness (or touch the ledger) — the compiler rejects it ("circuit divide is marked pure but is actually impure because it calls witness divMod" — observed in this wave's first gate run; negative control re-confirmed 2026-11-28T17:05Z). Probe nuance (6 variants this session, compactc 0.36.1): the modifier check is enforced only on **exported** circuits — the same witness-calling body as an *unexported* `pure` circuit compiles exit 0, and an exported `pure` circuit that writes the ledger fails with "impure because it accesses ledger field". Use a non-pure circuit with a ledger write.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T08:02:23Z (offline, `--skip-zk`): exit 0 (after the pure/witness fix; first attempt exited 255 with the impurity error quoted above). Re-run 2026-11-28T17:05:09Z (octanode, this session): exit 0; negative control (exported `pure` + witness call) exited 255 with the quoted error.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
