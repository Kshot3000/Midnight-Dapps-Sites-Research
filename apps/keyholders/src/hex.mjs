/** An error whose message is written for the person using the tool. */
export class KeyholdersError extends Error {}

export const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export function fromHex(text, what = "This value") {
  if (typeof text !== "string" || !text || text.length % 2 || /[^0-9a-f]/i.test(text)) throw new KeyholdersError(`${what} is not valid hexadecimal.`);
  return Uint8Array.from(text.match(/../g), (pair) => Number.parseInt(pair, 16));
}

export async function sha256(bytes) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}
