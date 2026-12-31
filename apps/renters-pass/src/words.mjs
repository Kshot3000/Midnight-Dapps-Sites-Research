// Turns short texts into the contract's numbers and back.
import { utf8ToBytes } from "@noble/hashes/utils.js";

export const NAME_BYTES = 31;
export const CONTACT_BYTES = 4 * 31;

// Drops characters that can't be seen but can hide or reorder a line of text.
export const tidy = (text) => String(text ?? "").normalize("NFC").replace(/\s+/gu, " ").replace(/[\p{Cc}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu, "").trim();

const pack = (bytes) => bytes.reduceRight((total, byte) => (total << 8n) + BigInt(byte), 0n);
const unpack = (field) => {
  const bytes = [];
  for (let rest = field; rest > 0n; rest >>= 8n) bytes.push(Number(rest & 0xffn));
  return bytes;
};
// Somebody could seal nonsense on purpose, so this has to read anything.
const read = (bytes) => tidy(new TextDecoder().decode(Uint8Array.from(bytes)));

export function packName(name) {
  const bytes = utf8ToBytes(tidy(name));
  if (!bytes.length) throw new Error("Type a name.");
  if (bytes.length > NAME_BYTES) throw new Error(`That name is too long. It can be ${NAME_BYTES} letters, fewer with accents.`);
  return pack(bytes);
}

export function packContact(text) {
  const bytes = utf8ToBytes(tidy(text));
  if (!bytes.length) throw new Error("Type a phone number or an email address.");
  if (bytes.length > CONTACT_BYTES) throw new Error(`Keep it under ${CONTACT_BYTES} letters.`);
  return [0, 1, 2, 3].map((i) => pack(bytes.slice(31 * i, 31 * (i + 1))));
}

export const unpackWords = ([name, ...contact]) => ({ name: read(unpack(name)), contact: read(contact.flatMap(unpack)) });
