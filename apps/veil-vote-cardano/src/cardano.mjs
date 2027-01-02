// What a Cardano wallet hands back when it signs a text (CIP-30 signData, which
// uses CIP-8 envelopes), and stake addresses (CIP-19).
import { ed25519 } from "@noble/curves/ed25519.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export const MAINNET = 0xe1, TESTNET = 0xe0;
export const keyHash = (publicKey) => blake2b(publicKey, { dkLen: 28 });

/** The text the wallet shows and signs. It names one ballot and one ticket. */
export const signInText = (contractAddress, ticket) => `VeilVote sign-in\nBallot ${contractAddress}\nTicket ${bytesToHex(ticket)}`;

// ---- Bech32 (BIP-173) ----------------------------------------------------------

const LETTERS = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const checksum = (values) => values.reduce((sum, value) => {
  const top = sum >>> 25;
  let next = ((sum & 0x1ffffff) << 5) ^ value;
  [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((top >> i) & 1) next ^= g; });
  return next;
}, 1);
const spread = (prefix) => [...[...prefix].map((c) => c.charCodeAt(0) >> 5), 0, ...[...prefix].map((c) => c.charCodeAt(0) & 31)];

function regroup(values, from, to, pad) {
  let bits = 0, held = 0;
  const out = [];
  for (const value of values) {
    held = ((held << from) | value) & 0xfff;
    bits += from;
    while (bits >= to) { bits -= to; out.push((held >> bits) & ((1 << to) - 1)); }
  }
  if (pad && bits) out.push((held << (to - bits)) & ((1 << to) - 1));
  return out;
}

export function stakeAddress(hash, tag) {
  const prefix = tag === MAINNET ? "stake" : "stake_test";
  const data = regroup([tag, ...hash], 8, 5, true);
  const sum = checksum([...spread(prefix), ...data, 0, 0, 0, 0, 0, 0]) ^ 1;
  return `${prefix}1${[...data, ...Array.from({ length: 6 }, (_, i) => (sum >> (5 * (5 - i))) & 31)].map((v) => LETTERS[v]).join("")}`;
}

/** Reads a stake address into { tag, hash }. Scripts can't sign, so they are refused. */
export function readStakeAddress(text) {
  const address = String(text).trim();
  const split = address.lastIndexOf("1");
  const prefix = address.slice(0, split);
  const values = [...address.slice(split + 1)].map((c) => LETTERS.indexOf(c));
  if (!["stake", "stake_test"].includes(prefix) || values.includes(-1) || checksum([...spread(prefix), ...values]) !== 1) throw new Error("That is not a Cardano stake address.");
  return readAddressBytes(Uint8Array.from(regroup(values.slice(0, -6), 5, 8, false)));
}

export function readAddressBytes(bytes) {
  if (bytes.length === 29 && (bytes[0] === 0xf0 || bytes[0] === 0xf1)) throw new Error("That stake address belongs to a script. Only wallets can sign in.");
  if (bytes.length !== 29 || (bytes[0] !== TESTNET && bytes[0] !== MAINNET)) throw new Error("That is not a Cardano stake address.");
  return { tag: bytes[0], hash: bytes.slice(1) };
}

// ---- The little CBOR that CIP-8 uses ----------------------------------------------

function readCbor(bytes) {
  let at = 0;
  const fail = () => { throw new Error("The wallet's answer could not be read."); };
  const take = (n) => { if (at + n > bytes.length) fail(); at += n; return bytes.subarray(at - n, at); };
  const read = () => {
    const [first] = take(1);
    const kind = first >> 5, small = first & 31;
    if (kind === 7) return small === 20 ? false : small === 21 ? true : small === 22 ? null : fail();
    if (small > 26) fail();
    const n = small < 24 ? small : take(2 ** (small - 24)).reduce((total, byte) => total * 256 + byte, 0);
    if (kind === 0) return n;
    if (kind === 1) return -1 - n;
    if (kind === 2) return take(n).slice();
    if (kind === 3) return new TextDecoder().decode(take(n));
    if (kind === 4) return Array.from({ length: n }, read);
    if (kind === 5) return new Map(Array.from({ length: n }, () => [read(), read()]));
    return read(); // a tag: ignore it and read what it labels
  };
  const value = read();
  if (at !== bytes.length) fail();
  return value;
}

const named = (address) => [Uint8Array.of(0x67), utf8ToBytes("address"), Uint8Array.of(0x58, 0x1d), address];
/** Most wallets name the address once in their headers. Lace also gives it as the key's id. */
const headersFor = (address, lace) => lace
  ? concatBytes(Uint8Array.of(0xa3, 0x01, 0x27, 0x04, 0x58, 0x1d), address, ...named(address))
  : concatBytes(Uint8Array.of(0xa2, 0x01, 0x27), ...named(address));

/** The exact bytes a wallet signs, which the contract rebuilds. */
export function signedBytes({ tag, hash }, text, lace = false) {
  const payload = utf8ToBytes(text);
  if (payload.length !== 160) throw new Error("The sign-in text has the wrong length.");
  const headers = headersFor(Uint8Array.of(tag, ...hash), lace);
  const bytes = concatBytes(Uint8Array.of(0x84, 0x6a), utf8ToBytes("Signature1"), Uint8Array.of(0x58, headers.length), headers, Uint8Array.of(0x40, 0x58, 0xa0), payload);
  return { headers, bytes };
}

const point = (bytes) => {
  const { x, y } = ed25519.Point.fromBytes(bytes).toAffine();
  return { x, y };
};

/**
 * Checks a wallet's answer to signData and turns it into the contract's input.
 * answer: { signature, key }, both hex, as CIP-30 defines them. post is the same for
 * the light contract, which keeps the wallet's own bytes.
 */
export function readWalletAnswer(answer, account, text) {
  const [envelope, , payload, signature] = readCbor(hexToBytes(answer.signature));
  const publicKey = readCbor(hexToBytes(answer.key)).get(-2);
  if (!(publicKey instanceof Uint8Array) || publicKey.length !== 32 || signature?.length !== 64) throw new Error("The wallet's answer could not be read.");
  if (bytesToHex(keyHash(publicKey)) !== bytesToHex(account.hash)) throw new Error("The wallet signed with a different address. Pick the account whose stake address you entered.");
  if (new TextDecoder().decode(payload) !== text) throw new Error("The wallet signed a different text.");
  const lace = envelope?.length === 74;
  const { headers, bytes } = signedBytes(account, text, lace);
  if (!(envelope instanceof Uint8Array) || bytesToHex(envelope) !== bytesToHex(headers)) throw new Error("This wallet wraps its signatures in a way the ballot can't read yet. Try another Cardano wallet.");
  if (!ed25519.verify(signature, bytes, publicKey, { zip215: false })) throw new Error("The wallet's signature is not valid.");
  let s = 0n;
  for (let i = 63; i >= 32; i--) s = s * 256n + BigInt(signature[i]);
  const post = { key: publicKey, r: signature.slice(0, 32), s: signature.slice(32), lace, ticket: hexToBytes(text.slice(-64)) };
  return { post, publicKey, key: point(publicKey), circuit: lace ? "signInLace" : "signIn", signature: { r: point(signature.slice(0, 32)), s } };
}
