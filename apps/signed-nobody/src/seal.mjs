// Seals letters so that only one person can open them: X25519 to agree on a key,
// HKDF-SHA-256 to derive it and AES-256-GCM to lock the text. Each letter has its
// own key, so publishing the key of one opens nothing else.
import { x25519 } from "@noble/curves/ed25519.js";

const encode = (text) => new TextEncoder().encode(text);
const join = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]));
export const toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
export const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

const PUBLIC = 32;
// Letters are filled up to a multiple of this, so their length gives little away.
const BLOCK = 256;
export const LONGEST_LETTER = 2000;
// Never used twice with the same key, because every letter has a new one.
const NONCE = new Uint8Array(12);

async function derive(secret, salt, info) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: encode(info) }, base, 256));
}
const lock = (key, use) => crypto.subtle.importKey("raw", key, "AES-GCM", false, [use]);

/** The key pair letters to this person are sealed for, made from their secret. */
export async function mailbox(secret, purpose) {
  const privateKey = await derive(secret, new Uint8Array(32), `signed-nobody:mailbox:v1:${purpose}`);
  return { privateKey, publicKey: x25519.getPublicKey(privateKey) };
}

const letterKey = (shared, sender, receiver) => derive(shared, join(sender, receiver), "signed-nobody:letter:v1");

export async function seal(letter, receiver) {
  const text = encode(JSON.stringify(letter));
  if (text.length > LONGEST_LETTER * 4) throw new Error("This letter is too long.");
  const filled = new Uint8Array(Math.ceil((text.length + 1) / BLOCK) * BLOCK).fill(32);
  filled.set(text);
  const once = x25519.keygen();
  const key = await letterKey(x25519.getSharedSecret(once.secretKey, receiver), once.publicKey, receiver);
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: NONCE }, await lock(key, "encrypt"), filled));
  return toBase64(join(once.publicKey, locked));
}

/** The key of one letter, for its receiver to open it or to publish. */
export async function keyOf(sealed, { privateKey, publicKey }) {
  const sender = fromBase64(sealed).slice(0, PUBLIC);
  return letterKey(x25519.getSharedSecret(privateKey, sender), sender, publicKey);
}

export async function openWith(sealed, key) {
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: NONCE }, await lock(key, "decrypt"), fromBase64(sealed).slice(PUBLIC));
  return JSON.parse(new TextDecoder().decode(text));
}
export const open = async (sealed, box) => openWith(sealed, await keyOf(sealed, box));
