// The lists of who may sign in to a ballot: every wallet with enough ADA staked in
// one epoch. A list is cut into 256 files by the first byte of the wallet's key
// hash, so that a browser only loads the pieces it needs and nobody has to be asked
// about anyone's address. The ballot's contract names its list by fingerprint.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

/**
 * The lists this page knows. A ballot can name any of them, so one that was used stays.
 * tag: the first byte of its stake addresses. least: the smallest size in it.
 */
export const LISTS = {
  "mainnet-677": { tag: 0xe1, least: 6, fingerprint: "8a5a8c7133758f8d2a80a72c4f714a5aedd36233ee11736917374246cd314955" },
  "preprod-333": { tag: 0xe0, least: 0, fingerprint: "a71ad8c276f74d145639593ad2ad5b00e7fef801bc4dda2fa9236af3a3cd2d71" },
  // For trying it out: any wallet, with ADA or without, and made-up ones too.
  anyone: { least: 0 },
};

// How much a wallet counts for: its ADA, rounded down to 1, 2, 5, 10, 20, 50 and so on.
// Exact amounts would give votes away, because a total can often be made up in only one way.
export const weightOf = (size) => [1n, 2n, 5n][size % 3] * 10n ** BigInt(Math.floor(size / 3));
export const SIZES = 34; // up to 100 billion, more than all the ADA there is
export function sizeOf(ada) {
  if (ada < 1n) throw new Error("No ADA, no size.");
  let size = 0;
  while (size + 1 < SIZES && weightOf(size + 1) <= ada) size++;
  return size;
}

// Bytes 1 to 15 of the key hash, then the size. 128 bits with the first byte, far too many to forge.
const ROW = 16;
export function packList(accounts) {
  const parts = Array.from({ length: 256 }, () => []);
  for (const { hash, size } of accounts) parts[hash[0]].push(Uint8Array.of(...hash.slice(1, ROW), size));
  return parts.map((rows) => {
    const sorted = rows.sort((a, b) => (bytesToHex(a) < bytesToHex(b) ? -1 : 1)), bytes = new Uint8Array(sorted.length * ROW);
    sorted.forEach((row, i) => bytes.set(row, i * ROW));
    return bytes;
  });
}

/** The size of a wallet in the file for its first byte, or nothing. The rows are sorted. */
export function findIn(bytes, hash) {
  const wanted = bytesToHex(hash.slice(1, ROW));
  for (let low = 0, high = bytes.length / ROW - 1; low <= high;) {
    const middle = (low + high) >> 1, row = bytesToHex(bytes.subarray(middle * ROW, middle * ROW + ROW - 1));
    if (row === wanted) return bytes[middle * ROW + ROW - 1];
    if (row < wanted) low = middle + 1; else high = middle - 1;
  }
  return undefined;
}

/** fingerprint: what the contract says. load(file) gives the bytes of one of the list's files. */
export function openList(fingerprint, load) {
  const files = new Map();
  const same = (bytes, hash) => { if (bytesToHex(sha256(bytes)) !== hash) throw new Error("The list of wallets isn’t the one this ballot names."); return bytes; };
  const keep = (key, work) => {
    if (!files.has(key)) files.set(key, work().catch((error) => { files.delete(key); throw error; }));
    return files.get(key);
  };
  const about = () => keep("about", async () => JSON.parse(new TextDecoder().decode(same(await load("about.json"), fingerprint))));
  return {
    about,
    async find(hash) {
      const { parts } = await about(), name = hash[0].toString(16).padStart(2, "0");
      return findIn(await keep(name, async () => same(await load(`${name}.bin`), parts[hash[0]])), hash);
    },
  };
}
