// The link people send each other. What comes after the # never leaves the browser,
// so no server sees it. Whoever has the link can read the question and the names.
const ADDRESS = /^[0-9a-f]{64}$/;
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

export const voteLink = (page, address, link) => `${page}#vote=${address}&key=${base64(link)}`;
/** Gives { address, link }, { broken: true }, or undefined if the address bar holds no vote. */
export function readLink(hash) {
  const wanted = new URLSearchParams(hash.replace(/^#/, "")), address = wanted.get("vote");
  if (address === null) return undefined;
  try {
    const link = unbase64(wanted.get("key") ?? "");
    return ADDRESS.test(address) && link.length === 32 ? { address, link } : { broken: true };
  } catch { return { broken: true }; }
}
