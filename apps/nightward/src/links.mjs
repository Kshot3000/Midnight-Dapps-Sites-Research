// The links an asker sends. What comes after the # never leaves the browser, so no server
// sees it. An invitation works once. The team's link shows the answers and can't give one.
const ADDRESS = /^[0-9a-f]{64}$/;
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
const bytesOf = (number) => Uint8Array.from(number.toString(16).padStart(62, "0").match(/../g), (pair) => Number.parseInt(pair, 16));
const numberOf = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);

export const invitationLink = (page, address, link, invitation) => `${page}#study=${address}&key=${base64(link)}&invite=${base64(bytesOf(invitation))}`;
export const teamLink = (page, address, link) => `${page}#study=${address}&key=${base64(link)}&team`;
/** Gives { address, link, invitation, team }, { broken: true }, or undefined if the address bar holds no study. */
export function readLink(hash) {
  const wanted = new URLSearchParams(hash.replace(/^#/, "")), address = wanted.get("study");
  if (address === null) return undefined;
  try {
    const link = unbase64(wanted.get("key") ?? ""), invite = wanted.has("invite") ? unbase64(wanted.get("invite")) : undefined, team = wanted.has("team");
    if (!ADDRESS.test(address) || link.length !== 32 || (invite ? invite.length !== 31 : !team)) return { broken: true };
    return { address, link, team, invitation: invite && numberOf(invite) };
  } catch { return { broken: true }; }
}
