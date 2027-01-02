// A real guest list as its host, its guests and its door see it. On the network what it's
// for is locked bytes, and a pass is a number that says nothing about who holds it.
import { CompactTypeField, CompactTypeVector, transientHash } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/guest-list/contract/index.js";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];
export { ledger };
export const { invitationCode, passCode, passStamp } = pureCircuits;
export const FEWEST = 2, MOST = 24;

/** Where a pass is on the list, as the proof needs it. Undefined if it isn't there. */
export function placeOf(passes, secret) {
  const pass = passCode(secret), root = passes.root().field;
  for (let i = 0n; i < passes.firstFree(); i++) {
    const path = passes.pathForLeaf(i, pass);
    if (pureCircuits.rootFrom(path).field === root) return path;
  }
  return undefined;
}
const pair = new CompactTypeVector(2, CompactTypeField), hash = (left, right) => transientHash(pair, [left, right]);
/**
 * Whether every pass in the tree is there to see. The contract takes any root the tree ever had, and
 * whoever opens it writes the first ones. A root that can't be worked out from the passes in the tree
 * could let in a pass that nobody sees.
 */
export function hidesNothing(tree) {
  const nobody = new Uint8Array(32), roots = [], taken = tree.firstFree();
  for (let i = 0n; i < taken; i++) {
    // What the tree was just before this one came: everything to its left. An empty part counts as zero.
    const { path } = tree.pathForLeaf(i, nobody);
    if (i === taken - 1n && path.some(({ goes_left, sibling }) => goes_left && sibling.field !== 0n)) return false;
    roots.push(path.reduce((root, { goes_left, sibling }) => !goes_left ? hash(sibling.field, root) : root && hash(root, 0n), 0n));
  }
  const now = tree.root().field, history = [...tree.history()].map(({ field }) => field);
  return (taken > 0n || now === 0n) && history.length === roots.length + 1 && [...roots, now].every((root) => history.includes(root));
}
const NOWHERE = (pass) => ({ leaf: pass, path: Array.from({ length: 5 }, () => ({ sibling: { field: 0n }, goes_left: false })) });
export const contract = new Contract({
  invitation: given("invitation"), passSecret: given("passSecret"),
  place: ({ privateState, ledger: now }, pass) => [privateState, placeOf(now.passes, privateState.passSecret) ?? NOWHERE(pass)],
});

const utf8 = new TextEncoder();
const big = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);
/** A number nobody can guess, for an invitation or a pass. */
export const newSecret = () => big(crypto.getRandomValues(new Uint8Array(31)));
export const newLinkKey = () => crypto.getRandomValues(new Uint8Array(32));
export const tidy = (text) => text.normalize("NFKC").trim().replace(/\s+/g, " ");
/** What the constructor wants: a code for every invitation, and zeros after them. */
export const codesFor = (secrets) => Array.from({ length: MOST }, (_, i) => i < secrets.length ? invitationCode(secrets[i]) : 0n);

/** The names somebody typed, one on each line. They never leave the browser. */
export function readNames(text) {
  const names = text.split("\n").map(tidy).filter(Boolean);
  if (names.length < FEWEST) throw new Error("Invite at least two people. With one guest, everybody knows who came in.");
  if (names.length > MOST) throw new Error(`That’s ${names.length} names. One list holds ${MOST}.`);
  return names;
}

// ---- Locked with the link -------------------------------------------------------------

const ROOM = 192, IV = 12, TAG = 16;
const keyOf = async (link) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("nightpass:list:v1"), ...link])), "AES-GCM", false, ["encrypt", "decrypt"]);
export async function lockTitle(title, link) {
  const plain = new Uint8Array(ROOM - IV - TAG), bytes = utf8.encode(tidy(title)), iv = crypto.getRandomValues(new Uint8Array(IV));
  if (!bytes.length) throw new Error("Say what the list is for first.");
  if (bytes.length > plain.length) throw new Error("That’s too long. Make it shorter.");
  plain.set(bytes);
  return new Uint8Array([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(link), plain))]);
}
async function unlockTitle(bytes, link) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, IV) }, await keyOf(link), bytes.slice(IV));
  return new TextDecoder("utf-8", { fatal: true }).decode(plain).replace(/\0+$/, "");
}

// ---- The door's question -----------------------------------------------------------------

// Nothing that looks like something else when somebody reads it out.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** Six letters and digits. A new one for every guest. */
export function newDoorCode() {
  let code = "";
  while (code.length < 6) { const [byte] = crypto.getRandomValues(new Uint8Array(1)); if (byte < 248) code += LETTERS[byte % LETTERS.length]; }
  return code;
}
/** What the contract gets to see instead: a hash of the code and the list it's for. */
export async function questionFor(address, typed) {
  const code = typed.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== 6 || [...code].some((letter) => !LETTERS.includes(letter))) throw new Error("Type the six letters and numbers on the door’s screen.");
  return new Uint8Array(await crypto.subtle.digest("SHA-256", utf8.encode(`nightpass:door:v1:${address}:${code}`)));
}

/** Everything the page can see. now: seconds. Throws if the link is for another list, or the list isn't what it says. */
export async function readList(record, link, now = Math.floor(Date.now() / 1000)) {
  const size = Number(record.size), closes = Number(record.closes), unused = Number(record.invitations.size()), taken = Number(record.passes.firstFree()), inside = Number(record.stamps.size());
  let title;
  try { title = await unlockTitle(record.title, link); } catch (error) { throw new Error("This link doesn’t belong to this list. Ask for a new one, and copy all of it.", { cause: error }); }
  // Whoever opens a contract writes its first record, and could hide passes of their own in it.
  if (!title || size < FEWEST || size > MOST || unused + taken !== size || inside > taken || Number(record.answered.size()) !== inside || !hidesNothing(record.passes)) throw new Error("Something in this list doesn’t add up. Ask whoever sent it for a new one.");
  return { title, size, closes, closed: now >= closes, taken, inside, record };
}
export const isUnused = ({ record }, invitation) => record.invitations.member(invitationCode(invitation));
export const hasPass = ({ record }, secret) => Boolean(placeOf(record.passes, secret));
export const isInside = ({ record }, secret) => record.stamps.member(passStamp(secret));

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ title, size, closes, invitations }) => [title, size, closes, Object.assign(Array(MOST).fill(0n), [...invitations].slice(0, MOST))];
