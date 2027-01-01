// The codes and links people send each other. What comes after the # in a link
// never leaves the browser, so no server sees it.
const ADDRESS = /^[0-9a-f]{64}$/;
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const text = (bytes) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const FIELD = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;

/** What an employee sends their employer: where the money goes, and the public halves of their keys. */
export function payCode({ name, holder, box, coinPublicKey, encryptionPublicKey }) {
  return `pay-${base64(new Uint8Array([...fromHex(holder.toString(16).padStart(64, "0")), ...box, ...fromHex(coinPublicKey), ...fromHex(encryptionPublicKey), ...new TextEncoder().encode(name)]))}`;
}
export function readPayCode(code) {
  try {
    const bytes = unbase64(/^pay-([\w-]+)$/.exec(code.trim())[1]), part = (i) => bytes.slice(32 * i, 32 * i + 32), holder = BigInt(`0x${toHex(part(0))}`), name = text(bytes.slice(128));
    if (holder >= FIELD || !name.trim() || name.length > 64) throw new Error("Not a pay code.");
    return { name, holder, box: part(1), coinPublicKey: toHex(part(2)), encryptionPublicKey: toHex(part(3)) };
  } catch { throw new Error("That isn’t a pay code. It starts with “pay-”. Ask for it again, and copy all of it."); }
}

const packQuestion = ({ name, minimum, since, nonce }) => base64(new Uint8Array([...nonce, ...new TextEncoder().encode(JSON.stringify([name, Number(minimum), Number(since)]))]));
function unpackQuestion(packed) {
  const bytes = unbase64(packed), [name, minimum, since] = JSON.parse(text(bytes.slice(32)));
  if (typeof name !== "string" || !Number.isSafeInteger(minimum) || minimum < 1 || !Number.isSafeInteger(since) || since < 0) throw new Error("Not a question.");
  return { name: name.slice(0, 64), minimum: BigInt(minimum), since: BigInt(since), nonce: bytes.slice(0, 32) };
}
export const payrollLink = (page, address) => `${page}#payroll=${address}`;
export const askLink = (page, question) => `${page}#ask=${packQuestion(question)}`;
export const answerLink = (page, address, question) => `${page}#payroll=${address}&answers=${packQuestion(question)}`;

/** Gives { address }, { question } or both for an answer. Undefined if the address bar holds none of these. */
export function readLink(hash) {
  const wanted = new URLSearchParams(hash.replace(/^#/, "")), address = wanted.get("payroll"), asked = wanted.get("ask") ?? wanted.get("answers");
  if (!wanted.has("payroll") && !wanted.has("ask")) return undefined;
  if (address !== null && !ADDRESS.test(address)) return { broken: true };
  try { return { ...address && { address }, ...asked && { question: unpackQuestion(asked) } }; } catch { return { broken: true }; }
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
