// Built-in sample contracts for the auditor UI. All are small,
// synthetic, and written for this tool: the clean one keeps its
// credential secret private and compiles with Compact 0.36.1; the leaky
// one is a broken draft on purpose. Its reveal circuit is refused by the
// compiler, while revealThroughCopy, unlock, recordAge and sealVote compile and
// still give a secret away. Neither is a shipped contract. The two-file one is not
// either: it compiles, and its leak is in the file it imports. The fake-owner
// one compiles and leaks nothing, but anyone can pass its owner check.

export const CLEAN_SAMPLE = {
  name: "sample-credential.compact",
  source: `pragma language_version 0.28;
import CompactStandardLibrary;

export sealed ledger issuerDigest: Bytes<32>;
export ledger credentials: MerkleTree<10, Bytes<32>>;
export ledger acceptedChallenges: Set<Bytes<32>>;

witness issuerSecret(): Bytes<32>;
witness holderSecret(): Bytes<32>;
witness holderPath(leaf: Bytes<32>): MerkleTreePath<10, Bytes<32>>;

export pure circuit keyOf(secret: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "sample:issuer"), secret]);
}

export circuit issue(credential: Bytes<32>): [] {
  assert(disclose(keyOf(issuerSecret()) == issuerDigest), "not the issuer");
  credentials.insert(disclose(credential));
}

export circuit present(challenge: Bytes<32>): [] {
  const leaf = keyOf(holderSecret());
  const path = holderPath(leaf);
  assert(disclose(path.leaf == leaf), "path is for another credential");
  assert(credentials.checkRoot(disclose(merkleTreePathRoot<10, Bytes<32>>(path))), "credential not in the tree");
  acceptedChallenges.insert(disclose(challenge));
}
`,
};

export const LEAKY_SAMPLE = {
  name: "sample-leaky.compact",
  source: `pragma language_version 0.28;
import CompactStandardLibrary;

export ledger lastSecret: Bytes<32>;
export ledger ageHash: Bytes<32>;
export ledger voteSeal: Bytes<32>;
export ledger voteSalt: Bytes<32>;
export ledger lookups: Counter;

witness mySecret(): Bytes<32>;
witness myAge(): Uint<8>;

export circuit reveal(): [] {
  lastSecret = mySecret();
  lookups.increment(1);
}

export circuit revealThroughCopy(): [] {
  const copy = mySecret();
  lastSecret = disclose(copy);
  lookups.increment(1);
}

export circuit unlock(password: Bytes<32>): [] {
  lastSecret = disclose(password);
  lookups.increment(1);
}

export circuit recordAge(): [] {
  ageHash = disclose(persistentHash<Uint<8>>(myAge()));
  lookups.increment(1);
}

export circuit sealVote(vote: Boolean, salt: Bytes<32>): [] {
  voteSeal = disclose(persistentCommit<Boolean>(vote, salt));
  voteSalt = disclose(salt);
  lookups.increment(1);
}
`,
};

export const TWO_FILE_SAMPLE = {
  name: "sample-club.compact",
  source: `pragma language_version 0.28;
import CompactStandardLibrary;
import "./SampleRoster" prefix Roster_;

witness memberCode(): Bytes<32>;

export circuit join(): [] {
  Roster_join(memberCode());
}

export circuit leave(): [] {
  Roster_leave(memberCode());
}
`,
  files: [{
    path: "SampleRoster.compact",
    source: `module SampleRoster {
  import CompactStandardLibrary;

  export ledger members: Set<Bytes<32>>;
  export ledger lastLeft: Bytes<32>;

  circuit entryOf(code: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "sample:member"), code]);
  }

  export circuit join(code: Bytes<32>): [] {
    members.insert(disclose(entryOf(code)));
  }

  export circuit leave(code: Bytes<32>): [] {
    members.remove(disclose(entryOf(code)));
    lastLeft = disclose(code);
  }
}
`,
  }],
};

export const FAKE_OWNER_SAMPLE = {
  name: "sample-fake-owner.compact",
  source: `pragma language_version 0.28;
import CompactStandardLibrary;

export ledger owner: ZswapCoinPublicKey;
export ledger paused: Boolean;

constructor() {
  owner = disclose(ownPublicKey());
}

circuit onlyOwner(): [] {
  assert(ownPublicKey() == owner, "not the owner");
}

export circuit pause(): [] {
  onlyOwner();
  paused = true;
}

export circuit handOver(newOwner: ZswapCoinPublicKey): [] {
  onlyOwner();
  owner = disclose(newOwner);
}
`,
};

export const SAMPLES = [CLEAN_SAMPLE, LEAKY_SAMPLE, TWO_FILE_SAMPLE, FAKE_OWNER_SAMPLE];
