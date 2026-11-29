// Built-in sample contracts for the auditor UI. Both are small,
// synthetic, and written for this tool: the clean one keeps its
// credential secret private; the leaky one trips both warning shapes
// the auditor checks for. Neither is a shipped contract.

export const CLEAN_SAMPLE = {
  name: "sample-credential.compact",
  source: `pragma language_version 0.28;
import CompactStandardLibrary;

export sealed ledger issuerDigest: Bytes<32>;
export ledger acceptedChallenges: Set<Bytes<32>>;

witness issuerSecret(): Bytes<32>;
witness holderSecret(): Bytes<32>;
witness holderPath(digest: Bytes<32>): MerkleTreePath<10, Bytes<32>>;

export pure circuit keyOf(secret: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "sample:issuer"), secret]);
}

export circuit issue(): [] {
  assert(disclose(keyOf(issuerSecret()) == issuerDigest), "not the issuer");
}

export circuit present(challenge: Bytes<32>): [] {
  const path = holderPath(keyOf(holderSecret()));
  assert(path.isValid(), "credential not in the tree");
  acceptedChallenges.insert(disclose(challenge));
}
`,
};

export const LEAKY_SAMPLE = {
  name: "sample-leaky.compact",
  source: `pragma language_version 0.28;
import CompactStandardLibrary;

export ledger lastSecret: Bytes<32>;
export ledger lookups: Counter;

witness mySecret(): Bytes<32>;

export circuit reveal(): [] {
  lastSecret = mySecret();
  lookups.increment(1);
}

export circuit revealViaDisclose(): [] {
  const shown = disclose(mySecret());
  lookups.increment(1);
}
`,
};

export const SAMPLES = [CLEAN_SAMPLE, LEAKY_SAMPLE];
