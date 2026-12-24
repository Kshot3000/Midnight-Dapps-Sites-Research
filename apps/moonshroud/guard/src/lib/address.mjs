// Midnight addresses are Bech32m strings: mn_<type>[_<network>]1<data>.
// Mainnet addresses carry no network segment.
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
const BECH32M = 0x2bc830a3;
const KINDS = { addr: "unshielded", "shield-addr": "shielded", dust: "dust" };
const LENGTHS = { addr: 32, "shield-addr": 64 };

function polymod(values) {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i += 1) if ((top >>> i) & 1) chk ^= GENERATOR[i];
  }
  return chk >>> 0;
}
const expand = (hrp) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

function regroup(data, from, to, pad) {
  let acc = 0;
  let bits = 0;
  const out = [];
  for (const v of data) {
    acc = ((acc << from) | v) & 0xfff;
    bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & ((1 << to) - 1)); }
  }
  if (pad) { if (bits) out.push((acc << (to - bits)) & ((1 << to) - 1)); }
  else if (bits >= from || ((acc << (to - bits)) & ((1 << to) - 1))) return null;
  return out;
}

export function parseAddress(value) {
  if (typeof value !== "string" || !value) return { ok: false, reason: "No address was given." };
  if (value !== value.toLowerCase() && value !== value.toUpperCase()) return { ok: false, reason: "The address mixes upper and lower case." };
  const text = value.toLowerCase();
  const split = text.lastIndexOf("1");
  if (split < 1 || split + 7 > text.length) return { ok: false, reason: "This is not a Midnight address." };
  const hrp = text.slice(0, split);
  const words = [...text.slice(split + 1)].map((c) => CHARSET.indexOf(c));
  if (words.includes(-1)) return { ok: false, reason: "The address has characters that do not belong." };
  if (polymod([...expand(hrp), ...words]) !== BECH32M) return { ok: false, reason: "The address fails its built-in typo check." };
  const [prefix, type, network = "mainnet", ...rest] = hrp.split("_");
  if (prefix !== "mn" || rest.length || !KINDS[type]) return { ok: false, reason: "This is not a Midnight payment address." };
  const bytes = regroup(words.slice(0, -6), 5, 8, false);
  if (!bytes || (LENGTHS[type] && bytes.length !== LENGTHS[type])) return { ok: false, reason: "The address has the wrong length." };
  return { ok: true, kind: KINDS[type], network, bytes: Uint8Array.from(bytes), payload: text.slice(split + 1) };
}

export function encodeAddress(kind, network, bytes) {
  const type = Object.keys(KINDS).find((k) => KINDS[k] === kind);
  const hrp = `mn_${type}${network === "mainnet" ? "" : `_${network}`}`;
  const words = regroup(bytes, 8, 5, true);
  const mod = polymod([...expand(hrp), ...words, 0, 0, 0, 0, 0, 0]) ^ BECH32M;
  const check = [0, 1, 2, 3, 4, 5].map((i) => (mod >>> (5 * (5 - i))) & 31);
  return `${hrp}1${[...words, ...check].map((w) => CHARSET[w]).join("")}`;
}

// People compare the first and last few characters. An address that matches a
// known one there, and nowhere else, was made to be mistaken for it.
export function findLookalike(address, known) {
  const mine = parseAddress(address);
  if (!mine.ok) return null;
  return known.find((other) => {
    const theirs = parseAddress(other);
    return theirs.ok && other.toLowerCase() !== address.toLowerCase()
      && theirs.payload.slice(0, 4) === mine.payload.slice(0, 4)
      && theirs.payload.slice(-4) === mine.payload.slice(-4);
  }) ?? null;
}
