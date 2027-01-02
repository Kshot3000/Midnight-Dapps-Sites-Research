// The links people send each other. What comes after the # never leaves the browser.
// A voter's link names the ballot and says what it asks. A keeper's link also holds
// the secret that lets one person take one of the keys.
import { checkTerms } from "./open-ballot.mjs";

const base64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

/** keeper: { slot, invitation } for a keeper's link. */
export const ballotLink = (page, address, { question, list, byAda, least }, keeper) =>
  `${page}#ballot=${address}&asks=${base64(new TextEncoder().encode(JSON.stringify([question, list, byAda, least])))}${keeper ? `&key=${keeper.slot}.${base64(keeper.invitation)}` : ""}`;

/** Gives { address, terms, keeper }, { broken: true }, or undefined if the address bar holds no ballot. */
export function readLink(hash) {
  const parts = new URLSearchParams(hash.replace(/^#/, "")), address = parts.get("ballot");
  if (address === null) return undefined;
  try {
    const [question, list, byAda, least] = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(unbase64(parts.get("asks"))));
    const terms = checkTerms({ question, list, byAda, least }), [slot, secret] = parts.get("key")?.split(".") ?? [];
    const keeper = slot && { slot: Number(slot), invitation: unbase64(secret) };
    if (!/^[0-9a-f]{64}$/.test(address) || (keeper && (![1, 2].includes(keeper.slot) || keeper.invitation.length !== 32))) return { broken: true };
    return { address, terms, keeper };
  } catch { return { broken: true }; }
}
