// Holder keys. A key is made on the holder's own machine and only ever saved
// encrypted with a passphrase. The public key is what others need.
import { sampleSigningKey, signatureVerifyingKey, signingKeyFromBip340 } from "@midnightntwrk/ledger-v9";
import { KeyholdersError, fromHex, toHex } from "./hex.mjs";

const FORMAT = "keyholders-key/1";
const ROUNDS = 600_000;
const MIN_PASSPHRASE = 10;

const holder = (secret) => ({ secret, publicKey: signatureVerifyingKey(secret) });

export const createKey = () => holder(sampleSigningKey("schnorr"));

/** Takes a signing key as Midnight.js stores it: 64 hex characters, or {tag, value}. */
export function importKey(text) {
  let given = String(text).trim();
  if (given.startsWith("{")) {
    try { given = JSON.parse(given); } catch { throw new KeyholdersError("That is not a signing key."); }
  }
  const { tag, value } = typeof given === "string" ? { tag: "schnorr", value: given.replace(/^0x/i, "") } : given;
  if (!["schnorr", "ecdsa"].includes(tag) || !/^[0-9a-f]{64}$/i.test(value ?? "")) {
    throw new KeyholdersError("A signing key is 64 hexadecimal characters.");
  }
  try {
    return holder(tag === "schnorr" ? signingKeyFromBip340(fromHex(value)) : { tag, value: value.toLowerCase() });
  } catch (cause) {
    throw new KeyholdersError("That is not a valid signing key.", { cause });
  }
}

async function cipherKey(passphrase, salt, rounds, use) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, base, { name: "AES-GCM", length: 256 }, false, [use]);
}
// Ties the readable public key to the encrypted secret, so it cannot be swapped.
const label = ({ tag, value }) => new TextEncoder().encode(`${FORMAT}:${tag}:${value}`);

export async function lockKey({ secret, publicKey }, passphrase) {
  if ([...passphrase].length < MIN_PASSPHRASE) throw new KeyholdersError(`Use a passphrase of at least ${MIN_PASSPHRASE} characters.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: label(publicKey) },
    await cipherKey(passphrase, salt, ROUNDS, "encrypt"),
    new TextEncoder().encode(JSON.stringify(secret)),
  );
  return JSON.stringify({ format: FORMAT, publicKey, rounds: ROUNDS, salt: toHex(salt), iv: toHex(iv), sealed: toHex(new Uint8Array(sealed)) }, null, 2);
}

export async function unlockKey(text, passphrase) {
  let file;
  try { file = JSON.parse(text); } catch { /* reported below */ }
  if (file?.format !== FORMAT) throw new KeyholdersError("That is not a Keyholders key file.");
  const { rounds, publicKey } = file;
  if (!Number.isInteger(rounds) || rounds < 100_000 || rounds > 10_000_000 || typeof publicKey?.value !== "string") throw new KeyholdersError("That key file is damaged.");
  const [salt, iv, sealed] = ["salt", "iv", "sealed"].map((field) => fromHex(file[field], "The key file"));
  let opened;
  try {
    opened = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: label(publicKey) }, await cipherKey(passphrase, salt, rounds, "decrypt"), sealed);
  } catch (cause) {
    throw new KeyholdersError("Wrong passphrase, or the key file is damaged.", { cause });
  }
  return holder(JSON.parse(new TextDecoder().decode(opened)));
}
