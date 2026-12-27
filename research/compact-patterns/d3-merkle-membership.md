### D3 Merkle membership proofs

Category: D · Status: demonstrated

One-line invariant: a participant proves "I hold a key on the list" without revealing which one — a fixed-depth Merkle tree in ledger state, a `MerkleTreePath` witness, and a root check against the ledger root.

Compact features: `MerkleTree<N, T>`, `MerkleTreePath<N, T>`, `merkleTreePathRoot<N, T>` from `CompactStandardLibrary` — [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/voting/contract/voting.compact` lines 10–11 (`voters: MerkleTree<10, Bytes<32>>`), 26 (`witness voterPath()`), 84–93 (`enrol`), 129–131 (membership check inside `cast`).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// D3 pattern core: Merkle membership proof.
// Trimmed from midnight-examples voting @ 953f864 (voting.compact:10-11,
// 26, 84-93, 129-131): the admin enrols voter keys into a fixed-depth
// MerkleTree; a voter proves membership with a MerkleTreePath witness. The
// leaf is derived from the voter's secret inside the proof, so knowing a
// voter's public key is not enough to pass, and neither the key nor its
// position on the list is disclosed.
export ledger voters: MerkleTree<10, Bytes<32>>;
export ledger voterKeys: Set<Bytes<32>>;
export ledger enrolled: Counter;

witness voterPath(): MerkleTreePath<10, Bytes<32>>;
witness voterSecret(): Bytes<32>;

// The voter computes this off-chain and gives only the result to `enrol`.
export pure circuit voterKey(sk: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "d3:voter:"), sk]);
}

export circuit enrol(pk: Bytes<32>): [] {
  const k = disclose(pk);
  assert(!voterKeys.member(k), "Voter already enrolled");
  assert(enrolled.read() < 1024, "Voter list is full");
  voterKeys.insert(k);
  voters.insert(k);
  enrolled.increment(1);
}

export circuit proveMembership(): [] {
  const path = voterPath();
  assert(path.leaf == voterKey(voterSecret()), "Path is not for this voter");
  assert(voters.checkRoot(disclose(merkleTreePathRoot<10, Bytes<32>>(path))), "Not an enrolled voter");
}
```

Privacy contract: private: the voter's secret, and which leaf is theirs · proven publicly: that the caller holds the secret behind some leaf in the tree (root check against ledger state) · on the public ledger: the root, the enrolled keys (as a public `Set` in the canonical example), and the counter.

Documented leaks/traps: (1) The tree is **fixed depth**: `MerkleTree<10>` holds at most 2^10 = 1024 leaves — size the depth for the real cohort (A9's bounded-execution theme). (2) In the canonical voting example the allowlist is *also* kept in a public `Set` (`voterKeys`) — roster membership is observable by design (an allowlist of pseudonyms). If leaves must be private to a verifier who holds the list, the tree is the whole mechanism and the `Set` goes away. (3) The proof does not say who acted, so one voter can act many times: add a nullifier (B6) for one-time actions. (4) Anyone can call `enrol` in this core; E2 shows the admin check.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T04:46:51Z (offline, `--skip-zk`): exit 0.

Corrected 2026-12-26 (CLAUDE-PLAY-3): `proveMembership` took the voter's public key as an argument, so anyone could pass as any voter. It now needs the voter's secret, and no longer has a caller-named identity. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
