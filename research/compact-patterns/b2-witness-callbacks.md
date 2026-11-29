### B2 Witness callbacks: off-chain values, on-chain checks

Category: B · Status: demonstrated

One-line invariant: a witness function declares an off-chain computation whose output the circuit must re-check — three shapes recur across the examples: a witness **with arguments** (off-chain logic, enforced on-chain), a **private circuit argument** (a secret passed in; only its commitment is stored), and a witness **without arguments** (private data enters the ZK circuit on demand).

Compact features: `witness f(args): T` (argued and argument-free), non-exported helper `circuit`s, `persistentCommit`, `disclose()`. [explicit-disclosure](https://docs.midnight.network/compact/reference/explicit-disclosure.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/calculator/contract/calculator.compact` lines 21–32 (`divMod` witness + on-chain enforcement), `examples/private-party/contract/private-party.compact` lines 32–44 (`rsvp` on a private argument) and 111–115 (`commitAddress`), `examples/leaderboard/contract/leaderboard.compact` line 28 (`getCustomName` witness) and lines 52–58 (on-demand use).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// B2 pattern core: witness callbacks vs private circuit args — all three
// shapes from midnight-examples @ 953f864:
//   1. witness callback WITH args: off-chain logic, enforced on-chain
//      (calculator.compact:21-32)
//   2. private circuit ARG: secret passed in, only its commitment stored
//      (private-party.compact:32-44, 113-117)
//   3. witness callback on demand, no args (leaderboard.compact:28, 52-58)
export ledger result: Uint<16>;
export ledger hashedGuests: Set<Bytes<32>>;
export ledger displayName: Bytes<32>;

// Shape 1: declare an off-chain function expected to divide two numbers
// (calculator:21-22); enforce correct logic on-chain (calculator:24-27).
witness divMod(num1: Uint<16>, num2: Uint<16>): [Uint<16>, Uint<16>];

export circuit divide(num1: Uint<16>, num2: Uint<16>): [] {
    const [quo, rem] = divMod(num1, num2);
    assert(rem < num2 && quo * num2 + rem == num1, "incorrect division");
    result = disclose(quo);
}

// Shape 2: commit to the guest's address, salted with their secret — the
// commitment hides the address, and only someone holding the same secret
// can recompute it (private-party:113-117).
circuit commitAddress(_secret: Bytes<32>, _address: Bytes<32>): Bytes<32> {
    return persistentCommit<Bytes<32>>(_address, _secret);
}

export circuit rsvp(_address: Bytes<32>, _secret: Bytes<32>): [] {
    // party goer identity stays private: only the commitment is stored
    // (private-party:41-44; "doesn't need disclose bc persistentCommit").
    const commitHash = commitAddress(_secret, _address);
    assert(!hashedGuests.member(commitHash), "You are already on the list");
    hashedGuests.insert(commitHash);
}

// Shape 3: private data enters the ZK circuit on demand, no args
// (leaderboard:28, 38-39).
witness getCustomName(): Bytes<32>;

export circuit setName(): [] {
    displayName = disclose(getCustomName());
}
```

Privacy contract: private: the witness values themselves (the division inputs' quotient source, the guest's address+secret, the custom name before disclosure) · proven publicly: what the asserts re-check (the division identity, the membership state, the disclosed projection) · on the public ledger: the disclosed `result`, the salted commitments in `hashedGuests`, the disclosed `displayName` — never the raw secrets.

Documented leaks/traps: (1) Shape 1's safety rests entirely on the assert — witness outputs are UNTRUSTED inputs to the circuit (the standing rule is spelled out in zk-loan:92–94); a missing or wrong assert hands off-chain control to the prover silently. (2) The private-party comment "doesn't need disclose bc persistentCommit" (private-party:43–44) is a reading trap: B1's enforcer binds *witness* values, and here the commitment is circuit-computed — the pattern stays private by committing, not by any exemption. (3) This core takes a bare `Bytes<32>` address; the canonical uses the stdlib `UserAddress` type and passes `_address.bytes` (private-party:32, 42) — the nominal type keeps wallet addresses distinct from arbitrary bytes in the generated TypeScript surface. (4) Shape 3 discloses the name by choice; a display name is pseudonymous but still a public string — pair with B3 if cross-dApp unlinkability matters.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:48Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
