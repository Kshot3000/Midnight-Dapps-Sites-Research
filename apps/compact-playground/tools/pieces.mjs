// The pieces that tools/measure-costs.mjs measures, and how each one is used.
// $0, $1 … are the piece's hidden inputs. `out` is the type of `expr`: its value is
// compared with another hidden one, because a circuit has to do something with it.
// A piece with `does` changes the ledger instead and is written out as a statement.
const path = (levels) => `MerkleTreePath<${levels}, Bytes<32>>`;

export const PIECES = [
  { id: "transientHash", kind: "Hashes", name: "transientHash of two fields", ins: ["Field", "Field"], expr: "transientHash<Vector<2, Field>>([$0, $1])", out: "Field", note: "A network upgrade may change this hash, so don’t rely on old values of it forever." },
  { id: "transientHash32", kind: "Hashes", name: "transientHash of 32 bytes", ins: ["Bytes<32>"], expr: "transientHash<Bytes<32>>($0)", out: "Field", note: "Most of this is reading the 32 bytes." },
  { id: "persistentHash32", kind: "Hashes", name: "persistentHash of 32 bytes", ins: ["Bytes<32>"], expr: "persistentHash<Bytes<32>>($0)", out: "Bytes<32>", note: "SHA-256, so other software can make the same hash." },
  { id: "persistentHash256", kind: "Hashes", name: "persistentHash of 256 bytes", ins: ["Bytes<256>"], expr: "persistentHash<Bytes<256>>($0)", out: "Bytes<32>", note: "About 2,000 rows for every 64 bytes." },
  { id: "persistentCommit", kind: "Hashes", name: "persistentCommit of 32 bytes", ins: ["Bytes<32>", "Bytes<32>"], expr: "persistentCommit<Bytes<32>>($0, $1)", out: "Bytes<32>", note: "Twice a hash, because the random part is 32 bytes more." },
  { id: "keccak256", kind: "Hashes", name: "keccak256 of 32 bytes", ins: ["Bytes<32>"], expr: "keccak256<Bytes<32>>($0)", out: "Bytes<32>", note: "The hash Ethereum uses." },
  { id: "sha512", kind: "Hashes", name: "sha512 of 32 bytes", ins: ["Bytes<32>"], expr: "sha512<Bytes<32>>($0)", out: "Bytes<64>" },

  { id: "schnorr", kind: "Signatures", name: "Check a Jubjub Schnorr signature", ins: ["Field", "JubjubSchnorrSignature", "JubjubPoint"], expr: "jubjubSchnorrVerify<1>([$0], $1, $2)", out: "Boolean", note: "The one to pick when you choose the signer’s key. It costs less than one SHA-256." },
  { id: "ecdsa", kind: "Signatures", name: "Check a secp256k1 ECDSA signature", ins: ["Bytes<32>", "Secp256k1EcdsaSignature", "Secp256k1Point"], expr: "secp256k1EcdsaVerify($0, $1, $2)", out: "Boolean", once: true, note: "For Bitcoin and Ethereum keys. The message is already hashed." },
  { id: "ed25519", kind: "Signatures", name: "Check an Ed25519 signature", ins: ["Bytes<32>", "Ed25519Signature", "Curve25519Point"], expr: "ed25519Verify<32>($0, $1, $2)", out: "Boolean", once: true, note: "For Cardano and Solana keys, with a 32-byte message." },

  { id: "merkle20", kind: "Membership", name: "Follow a Merkle path, 20 levels", ins: [path(20)], expr: "merkleTreePathRoot<20, Bytes<32>>($0).field", out: "Field", note: "The levels are cheap. Hashing the leaf is most of it." },
  { id: "merkle20NoLeaf", kind: "Membership", name: "The same path with the leaf already hashed", ins: [path(20)], expr: "merkleTreePathRootNoLeafHash<20>($0).field", out: "Field", note: "Room for about a million entries." },

  { id: "ecMulGenerator", kind: "Curve math", name: "Make a Jubjub public key", ins: ["JubjubScalar"], expr: "ecMulGenerator($0)", out: "JubjubPoint" },
  { id: "ecMul", kind: "Curve math", name: "Multiply a Jubjub point", ins: ["JubjubPoint", "JubjubScalar"], expr: "ecMul($0, $1)", out: "JubjubPoint" },
  { id: "ecAdd", kind: "Curve math", name: "Add two Jubjub points", ins: ["JubjubPoint", "JubjubPoint"], expr: "ecAdd($0, $1)", out: "JubjubPoint", note: "This is why adding encrypted votes is cheap." },
  { id: "hashToCurve", kind: "Curve math", name: "Hash a field to a Jubjub point", ins: ["Field"], expr: "hashToCurve<Field>($0)", out: "JubjubPoint" },

  { id: "fieldMul", kind: "Small things", name: "Multiply two fields", ins: ["Field", "Field"], expr: "$0 * $1", out: "Field" },
  { id: "less64", kind: "Small things", name: "Compare two Uint<64>", ins: ["Uint<64>", "Uint<64>"], expr: "$0 < $1", out: "Boolean" },
  { id: "equal32", kind: "Small things", name: "Compare two Bytes<32>", ins: ["Bytes<32>", "Bytes<32>"], expr: "$0 == $1", out: "Boolean" },
  { id: "write32", kind: "Small things", name: "Add 32 hidden bytes to a ledger set", ins: ["Bytes<32>"], does: "seen.insert(disclose($0));", note: "The network’s own work isn’t in the proof, so the ledger costs few rows." },
];

/** One contract with a circuit for every piece, used `copies` times. */
export function probe(pieces, copies) {
  const witnesses = [], circuits = [];
  for (const { id, ins, expr, out, does, once } of pieces) {
    for (const count of copies) {
      if (once && count > 1) continue;
      const name = `${id}_${count}`, body = [];
      for (let copy = 0; copy < count; copy++) {
        const fill = (text) => ins.reduce((done, _, i) => done.replaceAll(`$${i}`, `v${copy}_${i}`), text);
        ins.forEach((type, i) => {
          witnesses.push(`witness ${name}_${copy}_${i}(): ${type};`);
          body.push(`const v${copy}_${i} = ${name}_${copy}_${i}();`);
        });
        if (does !== undefined) { body.push(fill(does)); continue; }
        witnesses.push(`witness ${name}_${copy}_out(): ${out};`);
        body.push(`assert(disclose((${fill(expr)}) == ${name}_${copy}_out()), "Not equal");`);
      }
      circuits.push(`export circuit ${name}(): [] {\n  ${[...body, "count.increment(1);"].join("\n  ")}\n}`);
    }
  }
  return `pragma language_version 0.29;\nimport CompactStandardLibrary;\nexport ledger count: Counter;\nexport ledger seen: Set<Bytes<32>>;\n${witnesses.join("\n")}\n${circuits.join("\n")}\n`;
}
