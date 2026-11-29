### A9 Bounded execution: fixed-size batch loops

Category: A · Status: demonstrated

One-line invariant: a circuit cannot loop over a variable-length collection — the canonical answer is a compile-time-constant loop bound (unrolled into the circuit by the compiler) plus a cursor in ledger state, so an unbounded amount of data migrates in bounded, resumable steps.

Compact features: `for (const i of 0..5)` over a compile-time range, nested `Map<Bytes<32>, Map<Uint<16>, Uint<64>>>`, `default<T>` initialization, `Map` cursor state. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/zk-loan.compact` lines 275–331 (`changePin`; bound comment 307–309, unrolled loop 309–330, cursor ledger 84–86, first-batch init 295–301, dense-id invariant 231–236).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// A9 pattern core: bounded execution / fixed-size batching (trimmed from
// zk-loan changePin, zk-loan.compact:275-331 @ 953f864). Circuits cannot
// loop over a variable-length collection, so the migration moves a FIXED
// batch of up to 5 loans per call; the DApp re-calls until the cursor
// clears (zk-loan:276-280).
export ledger loans: Map<Bytes<32>, Map<Uint<16>, Uint<64>>>;
export ledger onGoingPinMigration: Map<Bytes<32>, Uint<16>>;

export circuit changePinBatch(oldKey: Bytes<32>, newKey: Bytes<32>): [] {
    const disclosedOldPk = disclose(oldKey);
    const disclosedNewPk = disclose(newKey);

    assert(loans.member(disclosedOldPk), "Old PIN does not match any user");

    // First batch: start the cursor at 0 and make sure the destination exists.
    if (!onGoingPinMigration.member(disclosedOldPk)) {
        onGoingPinMigration.insert(disclosedOldPk, 0);
    }
    if (!loans.member(disclosedNewPk)) {
        loans.insert(disclosedNewPk, default<Map<Uint<16>, Uint<64>>>);
    }

    const lastMigratedSourceId: Uint<16> = onGoingPinMigration.lookup(disclosedOldPk);
    const lastDestinationId: Uint<16> = loans.lookup(disclosedNewPk).size() as Uint<16>;

    // Up to 5 loans per transaction. The bound is a compile-time constant,
    // so the loop is unrolled into the circuit (zk-loan:307-309).
    for (const i of 0..5) {
        if (onGoingPinMigration.member(disclosedOldPk)) {
            const sourceId = (lastMigratedSourceId + i + 1) as Uint<16>;
            const destinationId = (lastDestinationId + i + 1) as Uint<16>;

            if (loans.lookup(disclosedOldPk).member(sourceId)) {
                const value = loans.lookup(disclosedOldPk).lookup(sourceId);
                loans.lookup(disclosedNewPk).insert(destinationId, disclose(value));
                loans.lookup(disclosedOldPk).remove(sourceId);
                onGoingPinMigration.insert(disclosedOldPk, sourceId);
            } else {
                // No more loans: clear the migration flag.
                onGoingPinMigration.remove(disclosedOldPk);
            }
        }
    }
}
```

Privacy contract: private: nothing specific (the old/new keys are public circuit arguments in this core) · proven publicly: migration progress is implicit in the state · on the public ledger: the loans map and the `onGoingPinMigration` cursor — an observer can see a migration is in progress and roughly how far, never the values being moved here (amounts in this core; in the canonical, loan records under a re-derived key).

Documented leaks/traps: (1) The bound (5) is fixed at compile time — "the bound is a compile-time constant, so the loop is unrolled into the circuit" (zk-loan:307–308); the DApp re-calls the circuit until the cursor clears (zk-loan:277–280). There is no "loop until empty" inside a circuit. (2) This core takes the old/new keys as disclosed circuit arguments; the canonical binds them to PIN-derived witness identity instead (zk-loan:282–285) — the privacy of PIN rotation (old and new keys named together in one tx, zk-loan:98–102) is the canonical's, not this core's. (3) The `lastDestinationId + i + 1` addressing assumes loan ids are a dense sequence from 1 — the canonical's auto-increment invariant (zk-loan:231–236); a gapped id sequence would silently mis-migrate. (4) While a migration is in progress the canonical blocks new loans on the old key (zk-loan:133–134) so nothing lands behind the cursor — this core omits that flag; adopt it together.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:47Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
