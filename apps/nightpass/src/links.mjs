// The links a host sends. What comes after the # never leaves the browser, so no server
// sees it. An invitation works once. The door's link shows the list and lets nobody in.
const ADDRESS = /^[0-9a-f]{64}$/;
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
const bytesOf = (number) => Uint8Array.from(number.toString(16).padStart(62, "0").match(/../g), (pair) => Number.parseInt(pair, 16));
const numberOf = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);

export const invitationLink = (page, address, link, invitation) => `${page}#list=${address}&key=${base64(link)}&invite=${base64(bytesOf(invitation))}`;
export const doorLink = (page, address, link) => `${page}#list=${address}&key=${base64(link)}&door`;
/** Gives { address, link, invitation, door }, { broken: true }, or undefined if the address bar holds no list. */
export function readLink(hash) {
  const wanted = new URLSearchParams(hash.replace(/^#/, "")), address = wanted.get("list");
  if (address === null) return undefined;
  try {
    const link = unbase64(wanted.get("key") ?? ""), invite = wanted.has("invite") ? unbase64(wanted.get("invite")) : undefined, door = wanted.has("door");
    if (!ADDRESS.test(address) || link.length !== 32 || (invite ? invite.length !== 31 : !door)) return { broken: true };
    return { address, link, door, invitation: invite && numberOf(invite) };
  } catch { return { broken: true }; }
}
