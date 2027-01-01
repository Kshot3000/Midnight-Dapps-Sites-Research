// The link a client sends to the freelancer. The part after the # never leaves
// the browser, so no server sees the amount or the keys in it.
const ADDRESS = /^[0-9a-f]{64}$/;
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

export function invitation(page, address, { title, amount, nonce, invite }) {
  return `${page}#job=${address}&for=${base64(new Uint8Array([...nonce, ...invite, ...new TextEncoder().encode(JSON.stringify([Number(amount), title]))]))}`;
}

/** Gives the contract's address, and what an invitation carries. Undefined if this isn't a link to a job. */
export function readLink(hash) {
  const wanted = new URLSearchParams(hash.replace(/^#/, "")), address = wanted.get("job");
  if (!ADDRESS.test(address ?? "")) return undefined;
  if (!wanted.has("for")) return { address };
  try {
    const bytes = unbase64(wanted.get("for")), [amount, title] = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.slice(64)));
    if (!Number.isSafeInteger(amount) || amount < 1 || typeof title !== "string") throw new Error("Not an invitation.");
    return { address, offer: { nonce: bytes.slice(0, 32), invite: bytes.slice(32, 64), amount: BigInt(amount), title: title.slice(0, 60) } };
  } catch { return { address, broken: true }; }
}

const FIELD = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;
/** What an arbiter gives the client: the public half of their key. */
export const arbiterCode = (digest) => `arbiter-${digest.toString(16).padStart(64, "0")}`;
export function readArbiterCode(text) {
  const [, hex] = /^arbiter-([0-9a-f]{64})$/.exec(text.trim()) ?? [], digest = hex && BigInt(`0x${hex}`);
  if (!digest || digest >= FIELD) throw new Error("That isn’t an arbiter’s code. It starts with “arbiter-” and is 72 letters long.");
  return digest;
}

const LETTERS = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
/** The 32 bytes of a Midnight public key, as wallets write it (Bech32m), in hex. Some wallets give the hex itself. */
export function publicKey(text) {
  if (ADDRESS.test(text)) return text;
  const lower = text.toLowerCase(), split = lower.lastIndexOf("1"), values = [...lower.slice(split + 1)].map((letter) => LETTERS.indexOf(letter));
  const head = [...lower.slice(0, split)].map((letter) => letter.charCodeAt(0));
  let check = 1;
  for (const value of [...head.map((code) => code >> 5), 0, ...head.map((code) => code & 31), ...values]) {
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ value;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((word, i) => { if ((top >>> i) & 1) check ^= word; });
  }
  const bytes = [];
  let bits = 0, held = 0;
  for (const value of values.slice(0, -6)) {
    held = (held << 5) | value;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((held >> bits) & 255); held &= (1 << bits) - 1; }
  }
  if (split < 1 || values.includes(-1) || check >>> 0 !== 0x2bc830a3 || bytes.length !== 32) throw new Error("Your wallet gave an address this page can’t read.");
  return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
