// Payslips as the employer files them and the employee finds them. On the network
// a payslip is a date and 128 locked bytes. Only the employee's browser can open them.
import { holderKey, nameKey, payslipLeaf } from "./contracts.mjs";

const utf8 = new TextEncoder(), X = { name: "X25519" };
const ROOM = 128, MEMO = ROOM - 32 - 16 - 8 - 32; // The one-time key, the lock's own check, the amount and the salt.
export const MOST = 6;
const big = (bytes) => bytes.reduceRight((all, byte) => all * 256n + BigInt(byte), 0n);
const small = (value, length) => Uint8Array.from({ length }, (_, i) => Number((value >> BigInt(8 * i)) & 255n));

/** The same name however somebody types it, as the 64 bytes the contract takes. */
export function nameBytes(name) {
  const plain = name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase(), bytes = utf8.encode(plain), all = new Uint8Array(64);
  if (!bytes.length) throw new Error("Type a name first.");
  if (bytes.length > 64) throw new Error("That name is too long. Use up to 64 letters.");
  all.set(bytes);
  return all;
}
export const nameNumber = (name) => nameKey(nameBytes(name));

// A raw X25519 secret in the wrapping that browsers take.
const PKCS8 = [48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 110, 4, 34, 4, 32];
async function privateBox(secret) {
  try { return await crypto.subtle.importKey("pkcs8", new Uint8Array([...PKCS8, ...secret]), X, true, ["deriveBits"]); } catch { throw new Error("This browser is too old to lock payslips. Update it, or try another one."); }
}
export async function publicBox(secret) {
  const { x } = await crypto.subtle.exportKey("jwk", await privateBox(secret));
  return Uint8Array.from(atob(x.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
}
async function lockFor(secret, theirs, oneTime) {
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ ...X, public: await crypto.subtle.importKey("raw", theirs, X, false, []) }, await privateBox(secret), 256));
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("payday:slip:v1"), ...shared, ...oneTime])), "AES-GCM", false, ["encrypt", "decrypt"]);
}
const IV = new Uint8Array(12); // Each lock is used once.

/** Locks what the employee needs: how much, the salt of their payslip, and a line for them. */
export async function lockSlip(box, { amount, salt, memo = "" }, oneTime = crypto.getRandomValues(new Uint8Array(32))) {
  const words = utf8.encode(memo), plain = new Uint8Array(40 + MEMO);
  if (words.length > MEMO) throw new Error(`The note can have up to ${MEMO} letters.`);
  plain.set(small(amount, 8));
  plain.set(small(salt, 32), 8);
  plain.set(words, 40);
  const mine = await publicBox(oneTime);
  return new Uint8Array([...mine, ...new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: IV }, await lockFor(oneTime, box, mine), plain))]);
}

/** Gives undefined for a payslip that isn't for this key. */
export async function openSlip(secret, locked) {
  try {
    const mine = locked.slice(0, 32), plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: IV }, await lockFor(secret, mine, mine), locked.slice(32)));
    return { amount: big(plain.slice(0, 8)), salt: big(plain.slice(8, 40)), memo: new TextDecoder().decode(plain.slice(40)).replace(/\0+$/, "") };
  } catch { return undefined; }
}

/** This person's payslips in a payroll, oldest first. Only counts one whose sealed copy says the same. */
export async function findSlips(record, { secret, box, name }, seen = new Map()) {
  const holder = holderKey(secret), called = nameNumber(name), mine = [];
  for (const [serial, { paidAt, locked }] of record.filed) {
    if (!seen.has(serial)) {
      const slip = await openSlip(box, locked);
      const leaf = slip && payslipLeaf(holder, called, slip.amount, paidAt, serial, slip.salt);
      seen.set(serial, slip && record.payslips.findPathForLeaf(leaf) ? { ...slip, paidAt, serial, leaf } : undefined);
    }
    if (seen.get(serial)) mine.push(seen.get(serial));
  }
  return mine.sort((a, b) => Number(a.serial - b.serial));
}

/** The fewest payslips that reach the minimum, or undefined if up to six don't. */
export function choose(slips, { minimum, since }) {
  const picked = [];
  let total = 0n;
  for (const slip of slips.filter(({ paidAt }) => paidAt >= since).sort((a, b) => Number(b.amount - a.amount)).slice(0, MOST)) {
    if (total >= minimum) break;
    picked.push(slip);
    total += slip.amount;
  }
  return total >= minimum ? picked.sort((a, b) => Number(a.serial - b.serial)) : undefined;
}

/** What the contract asks for: always six places. Each unused one shows the first payslip's path, which isn't counted. */
export function places(record, picked) {
  const path = (slip) => record.payslips.findPathForLeaf(slip.leaf);
  return Array.from({ length: MOST }, (_, i) => {
    const slip = picked[i] ?? picked[0];
    return { used: i < picked.length, amount: slip.amount, paidAt: slip.paidAt, serial: slip.serial, salt: slip.salt, path: path(slip) };
  });
}
