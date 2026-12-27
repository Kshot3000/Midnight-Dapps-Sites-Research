### GAP-4 Timelocked, dispute-capable escrow with partial refunds (invented)

Category: G (invented gap 4) · Status: invented — run in a local simulator only, never deployed

One-line invariant: the sender locks unshielded funds with an absolute release time (E9 deadline gating); before release the sender can open a dispute, which blocks the recipient's release; after the dispute window, `resolveDispute` pays a partial refund — an arbiter named at deploy sets the amount the sender keeps, bounded by the deposit (Compact has no integer division) — with the A3 state machine making every transition explicit.

Compact features: E9 deadline gating (`blockTimeLt`/`blockTimeGte`), A3-style enum state machine, C2 unshielded sends (`sendUnshielded`/`receiveUnshielded`), B1 up-front argument disclosure. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: None — no official example exists (the outline's gap 4). Assembled from demonstrated building blocks: E9 (deadline gating), A3 (state machine), C2 (unshielded sends), B1 (argument disclosure).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// GAP-4 INVENTED PATTERN CORE (no official example exists — outline gap 4):
// timelocked, dispute-capable escrow with partial refunds. Unshielded NIGHT
// variant — the timelock/dispute/partial-refund MACHINERY is the pattern
// (E9 deadline gating + A3 state machine + C2 unshielded sends); a shielded-
// coin variant (C13-style commit escrow) is the natural upgrade path.
// Run in a local simulator only; never deployed.
export enum Phase {
    LOCKED,
    DISPUTED,
    RELEASED,
    REFUNDED
}

export sealed ledger sender: UserAddress;
export sealed ledger recipient: UserAddress;
// Hash keys of the two people who may act (B7). An address cannot be used for
// this: the contract cannot see who sent a transaction (B8).
export sealed ledger senderKey: Bytes<32>;
export sealed ledger arbiterKey: Bytes<32>;
export ledger phase: Phase;
export ledger deposit: Uint<128>;
export ledger releaseAt: Uint<64>;
export ledger disputeEnds: Uint<64>;

witness partySecret(): Bytes<32>;

// Each party computes this off-chain and shares only the result.
export pure circuit partyKey(sk: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "gap4:party:"), sk]);
}

constructor(sender_: UserAddress, recipient_: UserAddress, senderKey_: Bytes<32>, arbiterKey_: Bytes<32>) {
    assert(senderKey_ != arbiterKey_, "The sender cannot be the arbiter");
    senderKey = disclose(senderKey_);
    arbiterKey = disclose(arbiterKey_);
    sender = disclose(sender_);
    recipient = disclose(recipient_);
}

// The sender locks funds with an absolute release time (the E9 pattern: the
// deadline is a public argument, range-checked, and must be in the future).
// While locked, the sender can still open a dispute up to releaseAt; the
// dispute stays open for `disputeWindow` seconds after releaseAt.
export circuit depositFunds(amount: Uint<128>, releaseAt_: Uint<64>, disputeWindow: Uint<64>): [] {
    assert(partyKey(partySecret()) == senderKey, "Only the sender can deposit");
    assert(deposit == 0, "Already deposited");
    // B1/E9: disclose the caller-supplied args once, up front, before any
    // effect — including blockTimeLt, whose stdlib circuit may disclose the
    // bound it is checking (the e9-deadline-gating core does exactly this).
    const amt = disclose(amount);
    const dl = disclose(releaseAt_);
    const win = disclose(disputeWindow);
    assert(amt > 0, "Zero deposit");
    assert(dl < 1000000000000, "Release time out of range");
    assert(blockTimeLt(dl), "Release time is in the past");
    receiveUnshielded(default<Bytes<32>>, amt);
    deposit = amt;
    releaseAt = dl;
    disputeEnds = (dl + win) as Uint<64>;
    phase = Phase.LOCKED;
}

// After the timelock elapses and no dispute is open: the recipient takes
// everything.
export circuit release(): [] {
    assert(phase == Phase.LOCKED, "Not in LOCKED phase");
    assert(blockTimeGte(releaseAt), "Timelock not elapsed");
    sendUnshielded(default<Bytes<32>>, deposit, right<ContractAddress, UserAddress>(recipient));
    deposit = 0;
    phase = Phase.RELEASED;
}

// The sender opens a dispute before the timelock elapses. Once open, the
// recipient can no longer call release().
export circuit openDispute(): [] {
    assert(phase == Phase.LOCKED, "Not in LOCKED phase");
    assert(partyKey(partySecret()) == senderKey, "Only the sender can dispute");
    assert(blockTimeLt(releaseAt), "Too late to dispute — release is already available");
    phase = Phase.DISPUTED;
}

// After the dispute window elapses: partial refund. Compact has no integer
// division operator (absent from the parser and unused across all 13
// midnight-examples), so the split cannot be computed from a percentage: the
// arbiter passes the amount the SENDER keeps, and the contract bounds it.
// The rest goes to the recipient; either side may receive zero.
export circuit resolveDispute(toSender: Uint<128>): [] {
    assert(phase == Phase.DISPUTED, "Not in DISPUTED phase");
    assert(partyKey(partySecret()) == arbiterKey, "Only the arbiter can resolve");
    assert(blockTimeGte(disputeEnds), "Dispute window not elapsed");
    const amountToSender = disclose(toSender);
    assert(amountToSender <= deposit, "Refund exceeds the deposit");
    const toRecipient: Uint<128> = deposit - amountToSender;
    if (amountToSender > 0) {
        sendUnshielded(default<Bytes<32>>, amountToSender, right<ContractAddress, UserAddress>(sender));
    }
    if (toRecipient > 0) {
        sendUnshielded(default<Bytes<32>>, toRecipient, right<ContractAddress, UserAddress>(recipient));
    }
    deposit = 0;
    phase = Phase.REFUNDED;
}
```

Privacy contract: private: nothing — the unshielded NIGHT variant (sender, recipient, amounts all public); the shielded upgrade path is a C13-style commit escrow + this state machine · proven publicly: nothing · on the public ledger: the full lifecycle (deposit, phase, dispute, release/refund).

Honest limits (no official example — invented): (1) INVENTED — the dispute path runs in a local simulator; it has never been deployed. (2) The release time is an ABSOLUTE the sender picks, range-checked and future-checked (E9) — there is no "N seconds from now" primitive; the dApp client computes the absolute. (3) The partial-refund amount is chosen by the resolver and disclosed; the contract only bounds it (0 ≤ toSender ≤ deposit) — Compact has NO integer-division operator (absent from the parser; unused across all 13 examples), so a percentage split cannot be computed in-circuit. (4) The sender can open a dispute at the last moment before release — the race resolves by node ordering; the dApp should document the window. (5) Unshielded = the full transfer graph is public; a private escrow is C13 + this state machine (the upgrade path is the work, not the mechanism). (6) The arbiter is trusted: they alone decide the split, and if they never act a disputed deposit stays locked.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T04:05:36Z (offline, `--skip-zk`): exit 0. (4th gate attempt — 1st: the parser rejects integer division `/`; 2nd: B1 argument-disclosure path via `blockTimeLt`, fixed the E9 way: disclose into locals first).

Corrected 2026-12-26 (CLAUDE-PLAY-3): anyone could open a dispute or resolve one with any split, so whoever called first decided who got the money. The sender and an arbiter named at deploy now need their own secrets. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

