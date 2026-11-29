### E6 Ownership proof: the closest existing cousin of credential presentation

Category: E · Status: demonstrated

One-line invariant: the caller proves `ownerCommitment(their secret)` == the entry's stored `ownerHash` — knowledge of the preimage, never the preimage itself; the secret key is a witness input and is never disclosed.

Compact features: `witness`, domain-separated `persistentHash`, struct-valued `Map`, `Counter`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/leaderboard/contract/leaderboard.compact` — `ScoreEntry` 18–22, state + witness 24–28, `ownerCommitment` 30–32, `submitScore` 42–66 (the custom-name branch 52–58 = B2 shape 3, omitted from the core), `verifyOwnership` 68–79 (with the "proves ownership via a ZK proof without revealing the key" comment).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// E6 pattern core: per-entry ownership proof (trimmed from
// leaderboard.compact @ 953f864: ScoreEntry 18-22, ledger 24-25, witnesses
// 27-28, ownerCommitment 30-32, submitScore 42-66, verifyOwnership 75-79).
// The caller proves ownerCommitment(theirSecretKey) matches the entry's
// ownerHash; the secret key is a private input and is never disclosed.
struct ScoreEntry {
  score: Uint<64>,
  displayName: Bytes<32>,
  ownerHash: Bytes<32>
}

export ledger scores: Map<Uint<64>, ScoreEntry>;
export ledger nextId: Counter;

witness localSecretKey(): Bytes<32>;

export circuit ownerCommitment(sk: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "leaderboard:owner:"), sk]);
}

// The custom-name branch of the canonical (leaderboard.compact:52-58, shape 3
// of B2) is omitted from this core; the anonymous-hash branch is kept.
export circuit submitScore(score: Uint<64>): [] {
  const sk = localSecretKey();
  const ownerHash = ownerCommitment(sk);
  nextId.increment(1);
  const entryId = disclose(nextId.read() as Uint<64>);
  scores.insert(entryId, ScoreEntry {
    score: disclose(score),
    displayName: disclose(persistentHash<Bytes<32>>(sk)),
    ownerHash: disclose(ownerHash)
  });
}

// Prove ownership of an entry via ZK proof without revealing the key — the
// closest existing cousin of credential presentation (leaderboard.compact:68-79).
export circuit verifyOwnership(targetEntryId: Uint<64>): [] {
  assert(scores.member(disclose(targetEntryId)), "entry not found");
  const entry = scores.lookup(disclose(targetEntryId));
  const callerHash = ownerCommitment(localSecretKey());
  assert(callerHash == entry.ownerHash, "not the owner");
}
```

Privacy contract: private: the owner's secret · proven publicly: that the prover knows the preimage of the entry's `ownerHash` · on the public ledger: the entry — score, anonymous `displayName` hash, `ownerHash`.

Documented leaks/traps: (1) The `displayName` hashes the SAME secret: one owner's entries share the same name hash and the same `ownerHash` — the entries of one owner are linkable BY DESIGN (the proof binds one identity, it is not per-entry anonymity). (2) The custom-name branch (leaderboard:52–58) adds witness-callback complexity (B2) — the core keeps the anonymous-hash branch only. (3) This is the primitive under credential presentation: GAP-1 generalizes it to a non-consuming `present` + in-circuit revocation.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:33Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

