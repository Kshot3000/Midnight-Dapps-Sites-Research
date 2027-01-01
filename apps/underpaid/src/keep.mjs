// What this browser holds for each group: the invite, your sealed pay and, for
// whoever started it, the secret that closes the list. A group can't finish
// without every seat, so this can be saved to a file locked with a password and
// opened on another device.
import { fromHex, toHex } from "./hex.mjs";
import { CURRENCIES, MOST_PAY } from "./pay.mjs";

const ROUNDS = 600_000, MIN_PASSWORD = 12, MAX_FILE = 5_000_000;
const KIND = "underpaid:copy:v1", PREFIX = "underpaid:";
const text = new TextEncoder();
const isHex = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const isNumber = (value) => typeof value === "string" && /^[0-9]{1,80}$/.test(value);

/** Keeps only what this page would have written itself: { [group id]: entry }. */
export function cleanGroups(groups) {
  const clean = {};
  for (const [id, entry] of Object.entries(groups ?? {})) {
    if (!isHex(id) || !isHex(entry?.invite) || !CURRENCIES.includes(entry.currency)) continue;
    const { invite, currency, at, opener, seat, spoke } = entry;
    clean[id] = { invite, currency };
    if (Number.isFinite(at)) clean[id].at = at;
    if (isHex(opener)) clean[id].opener = opener;
    if (isHex(seat?.secret) && isNumber(seat.scalar) && isNumber(seat.pay) && Number(seat.pay) <= MOST_PAY) {
      clean[id].seat = { secret: seat.secret, scalar: seat.scalar, pay: seat.pay };
      if (Array.isArray(spoke)) clean[id].spoke = spoke.filter(Number.isInteger);
    }
  }
  return clean;
}

export function savedGroups(store) {
  const all = {};
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key.startsWith(PREFIX)) continue;
    try { all[key.slice(PREFIX.length)] = JSON.parse(store.getItem(key)); } catch { /* damaged, so leave it out */ }
  }
  return cleanGroups(all);
}

export const keepGroup = (store, id, entry) => store.setItem(`${PREFIX}${id}`, JSON.stringify(entry));
export const keptGroup = (store, id) => store.getItem(`${PREFIX}${id}`);

/** A kept entry as a Room uses it, with bytes as Uint8Array. */
export const unpack = (id, { invite, currency, at, opener, seat, spoke }) => ({
  id: fromHex(id), invite: fromHex(invite), currency, at, spoke,
  ...(opener && { opener: fromHex(opener) }),
  ...(seat && { seat: { secret: fromHex(seat.secret), scalar: BigInt(seat.scalar), pay: BigInt(seat.pay) } }),
});
export const pack = ({ invite, currency, at, opener, seat, spoke }) => ({
  invite: toHex(invite), currency, at, spoke,
  ...(opener && { opener: toHex(opener) }),
  ...(seat && { seat: { secret: toHex(seat.secret), scalar: String(seat.scalar), pay: String(seat.pay) } }),
});

/**
 * Adds a copy to what this browser already holds. What is here wins, unless only
 * the copy's seat is in the group on the network.
 * joined(id, seat): whether that seat is in that group.
 */
export function mergeGroups(here, copy, joined) {
  const all = { ...here };
  for (const [id, theirs] of Object.entries(copy)) {
    const mine = here[id];
    if (!mine) { all[id] = theirs; continue; }
    const both = { ...theirs, ...mine };
    const same = mine.seat?.secret === theirs.seat?.secret;
    const from = theirs.seat && !same && (!mine.seat || (!joined(id, mine.seat) && joined(id, theirs.seat))) ? theirs : mine;
    for (const name of ["seat", "spoke"]) if (from[name]) both[name] = from[name]; else delete both[name];
    if (same && theirs.spoke) both.spoke = [...new Set([...mine.spoke ?? [], ...theirs.spoke])];
    all[id] = both;
  }
  return all;
}

// ---- The locked file ---------------------------------------------------------------

const toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
const fromBase64 = (value) => Uint8Array.from(atob(value), (letter) => letter.charCodeAt(0));

async function keyFor(password, salt) {
  const base = await crypto.subtle.importKey("raw", text.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Something the person can fix, in words made for them. */
export class CopyError extends Error {}

export async function lockCopy(groups, password) {
  if (password.length < MIN_PASSWORD) throw new CopyError(`Use a password of at least ${MIN_PASSWORD} characters.`);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(KIND) }, await keyFor(password, salt), text.encode(JSON.stringify(groups)));
  return JSON.stringify({ kind: KIND, salt: toBase64(salt), iv: toBase64(iv), locked: toBase64(new Uint8Array(locked)) });
}

export async function openCopy(file, password) {
  let parts;
  try {
    if (file.length > MAX_FILE) throw new Error();
    const { kind, salt, iv, locked } = JSON.parse(file);
    if (kind !== KIND) throw new Error();
    parts = [salt, iv, locked].map(fromBase64);
  } catch { throw new CopyError("That isn’t a copy saved by this page."); }
  const [salt, iv, locked] = parts;
  let opened;
  try { opened = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: text.encode(KIND) }, await keyFor(password, salt), locked); } catch { throw new CopyError("That password doesn’t open this copy."); }
  const groups = cleanGroups(JSON.parse(new TextDecoder().decode(opened)));
  if (!Object.keys(groups).length) throw new CopyError("There are no groups in that copy.");
  return groups;
}
