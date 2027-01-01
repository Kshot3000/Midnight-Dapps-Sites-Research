// What this browser holds for each home: the landlord's key, or the renter's
// pass. Losing it means losing the home or the application, so it can be saved
// to a file locked with a password and opened on another device.
const ROUNDS = 600_000, MIN_PASSWORD = 12, MAX_FILE = 5_000_000;
const KIND = "renters-pass:copy:v1";
const text = new TextEncoder();
const toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
const fromBase64 = (value) => Uint8Array.from(atob(value), (letter) => letter.charCodeAt(0));

async function keyFor(password, salt) {
  const base = await crypto.subtle.importKey("raw", text.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function lockCopy(homes, password) {
  if (password.length < MIN_PASSWORD) throw new Error(`Use a password of at least ${MIN_PASSWORD} characters.`);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(KIND) }, await keyFor(password, salt), text.encode(JSON.stringify(homes)));
  return JSON.stringify({ kind: KIND, salt: toBase64(salt), iv: toBase64(iv), locked: toBase64(new Uint8Array(locked)) });
}

export async function openCopy(file, password) {
  let parts;
  try {
    if (file.length > MAX_FILE) throw new Error();
    const { kind, salt, iv, locked } = JSON.parse(file);
    if (kind !== KIND) throw new Error();
    parts = [salt, iv, locked].map(fromBase64);
  } catch { throw new Error("That isn’t a copy saved by this page."); }
  const [salt, iv, locked] = parts;
  let opened;
  try { opened = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: text.encode(KIND) }, await keyFor(password, salt), locked); } catch { throw new Error("That password doesn’t open this copy."); }
  const homes = cleanHomes(JSON.parse(new TextDecoder().decode(opened)));
  if (!Object.keys(homes).length) throw new Error("There are no homes in that copy.");
  return homes;
}

const isHex = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const isText = (value) => typeof value === "string" && value.length <= 200;
const isDollars = (value) => Number.isInteger(value) && value >= 0 && value <= 1_000_000;

/** Keeps only what this page would have written itself. */
export function cleanHomes(homes) {
  const clean = {};
  for (const [key, entry] of Object.entries(homes ?? {})) {
    if (!/^[0-9a-f]{1,64}$/.test(key) || !entry || typeof entry !== "object") continue;
    const { advert, at, landlord, renter } = entry, kept = {};
    if (isText(advert)) kept.advert = advert;
    if (Number.isFinite(at)) kept.at = at;
    if (typeof landlord === "string" && /^[0-9]{1,80}$/.test(landlord)) kept.landlord = landlord;
    if (renter && isHex(renter.pass) && isHex(renter.household) && isText(renter.name) && isDollars(renter.share)
      && Array.isArray(renter.jobs) && renter.jobs.every((job) => isText(job?.employer) && isDollars(job.monthly))) {
      kept.renter = { name: renter.name, share: renter.share, pass: renter.pass, household: renter.household, jobs: renter.jobs.map(({ employer, monthly }) => ({ employer, monthly })) };
      if (typeof renter.lastFiled === "string" && /^\d{4}-\d\d-\d\d$/.test(renter.lastFiled)) kept.renter.lastFiled = renter.lastFiled;
    }
    if (kept.landlord || kept.renter) clean[key] = kept;
  }
  return clean;
}

/**
 * Adds a copy to what this browser already holds. What is here wins, unless only
 * the copy's pass has an application on the network.
 * applied(key, renter): whether that pass has applied for that home.
 */
export function mergeHomes(here, copy, applied) {
  const all = { ...here };
  for (const [key, entry] of Object.entries(copy)) {
    const mine = here[key] ?? {}, both = { ...entry, ...mine };
    const renter = mine.renter && entry.renter && !applied(key, mine.renter) && applied(key, entry.renter) ? entry.renter : mine.renter ?? entry.renter;
    if (renter) both.renter = renter; else delete both.renter;
    all[key] = both;
  }
  return all;
}
