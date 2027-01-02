// The links people send each other. What comes after the # never leaves the browser, so no
// server sees it. An invitation works once. The box's own link shows how it's going.
const ADDRESS = /^[0-9a-f]{64}$/;
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
const bytesOf = (number) => Uint8Array.from(number.toString(16).padStart(62, "0").match(/../g), (pair) => Number.parseInt(pair, 16));
const numberOf = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);

/** What somebody who will read the reports sends to whoever starts the box. */
export const readerLink = (page, name, key) => `${page}#reader=${base64(key)}&name=${encodeURIComponent(name)}`;
export const boxLink = (page, address, link) => `${page}#box=${address}&key=${base64(link)}`;
/** Asks somebody to be the reader. */
export const askLink = (page) => `${page}#read`;
/** part: the 64 bytes that go with this seat. */
export const invitationLink = (page, address, link, invitation, part) => `${boxLink(page, address, link)}&seat=${base64(new Uint8Array([...bytesOf(invitation), ...part]))}`;

/**
 * Gives { ask: true }, { reader, name }, or { address, link } with { invitation, part } if it's somebody's seat.
 * { broken: true } for a damaged link, undefined if the address bar holds neither.
 */
export function readLink(hash) {
  const wanted = new URLSearchParams(hash.replace(/^#/, "")), address = wanted.get("box");
  if (hash === "#read") return { ask: true };
  try {
    if (wanted.has("reader")) {
      const reader = unbase64(wanted.get("reader")), name = (wanted.get("name") ?? "").trim().slice(0, 60);
      return reader.length === 65 && name ? { reader, name } : { broken: true };
    }
    if (address === null) return undefined;
    const link = unbase64(wanted.get("key") ?? ""), seat = wanted.has("seat") ? unbase64(wanted.get("seat")) : undefined;
    if (!ADDRESS.test(address) || link.length !== 32 || (seat && seat.length !== 95)) return { broken: true };
    return { address, link, ...(seat && { invitation: numberOf(seat.slice(0, 31)), part: seat.slice(31) }) };
  } catch { return { broken: true }; }
}
