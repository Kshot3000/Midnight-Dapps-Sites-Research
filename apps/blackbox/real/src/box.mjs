// A real box as the person who started it, the people in the group and the reader see it.
// What's in the envelopes is envelope.mjs's business.
import { CompactTypeField, CompactTypeVector, transientHash } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../../managed/real-box/contract/index.js";
import { publicKey } from "./envelope.mjs";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];
export { ledger };
export const { invitationCode, seatCode, envelopeStamp } = pureCircuits;
export const FEWEST = 3, MOST = 24, MOST_NEEDED = 5;

/** Where a seat is in the group, as the proof needs it. Undefined if it isn't there. */
export function placeOf(seats, secret) {
  const seat = seatCode(secret), root = seats.root().field;
  for (let i = 0n; i < seats.firstFree(); i++) {
    const path = seats.pathForLeaf(i, seat);
    if (pureCircuits.rootFrom(path).field === root) return path;
  }
  return undefined;
}
const pair = new CompactTypeVector(2, CompactTypeField), hash = (left, right) => transientHash(pair, [left, right]);
/**
 * Whether everybody in the tree is there to see. The contract takes any root the tree ever had, and
 * whoever opens it writes the first ones. A root that can't be worked out from the seats in the tree
 * could let in a seat that nobody sees.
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
const NOWHERE = (seat) => ({ leaf: seat, path: Array.from({ length: 5 }, () => ({ sibling: { field: 0n }, goes_left: false })) });
export const contract = new Contract({
  invitation: given("invitation"), seatSecret: given("seatSecret"),
  place: ({ privateState, ledger: now }, seat) => [privateState, placeOf(now.seats, privateState.seatSecret) ?? NOWHERE(seat)],
});

const utf8 = new TextEncoder();
/** A number nobody can guess, for an invitation or a seat. */
export const newSecret = () => crypto.getRandomValues(new Uint8Array(31)).reduce((all, byte) => all * 256n + BigInt(byte), 0n);
export const newLinkKey = () => crypto.getRandomValues(new Uint8Array(32));
export const tidy = (text) => text.normalize("NFKC").trim().replace(/\s+/g, " ");
/** What the constructor wants: a code for every invitation, and zeros after them. */
export const codesFor = (secrets) => Array.from({ length: MOST }, (_, i) => i < secrets.length ? invitationCode(secrets[i]) : 0n);

/** The names somebody typed, one on each line. They never leave the browser. */
export function readNames(text, needed) {
  const names = text.split("\n").map(tidy).filter(Boolean);
  if (names.length < FEWEST) throw new Error("A box needs at least three people. Write one name on each line, yours too if you’re in the group.");
  if (names.length > MOST) throw new Error(`That’s ${names.length} names. One box holds ${MOST}.`);
  if (needed >= names.length) throw new Error(`If all ${names.length} have to report, there’s nobody to hide among. Add people, or make it open with fewer reports.`);
  return names;
}

// ---- Locked with the link -----------------------------------------------------------------

const ROOM = 192, IV = 12, TAG = 16;
const keyOf = async (link) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("blackbox:box:v1"), ...link])), "AES-GCM", false, ["encrypt", "decrypt"]);
/** What the box is for and who reads it, for people with the link. */
export async function lockTitle(title, reader, link) {
  const plain = new Uint8Array(ROOM - IV - TAG), bytes = utf8.encode(`${tidy(title)}\n${tidy(reader)}`), iv = crypto.getRandomValues(new Uint8Array(IV));
  if (!tidy(title)) throw new Error("Say what the box is for first.");
  if (bytes.length > plain.length) throw new Error("That’s too long. Make it shorter.");
  plain.set(bytes);
  return new Uint8Array([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(link), plain))]);
}
async function unlockTitle(bytes, link) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, IV) }, await keyOf(link), bytes.slice(IV));
  return new TextDecoder("utf-8", { fatal: true }).decode(plain).replace(/\0+$/, "").split("\n");
}

/** Everything the page can see. now: seconds. Throws if the link is for another box, or the box isn't what it says. */
export async function readBox(address, record, link, now = Math.floor(Date.now() / 1000)) {
  const people = Number(record.people), needed = Number(record.needed), closes = Number(record.closes), unused = Number(record.invitations.size()), seated = Number(record.seats.firstFree()), envelopes = [...record.envelopes].map(([, envelope]) => envelope);
  let title, reads;
  try { [title, reads] = await unlockTitle(record.title, link); } catch (error) { throw new Error("This link doesn’t belong to this box. Ask for a new one, and copy all of it.", { cause: error }); }
  const wrong = new Error("Something in this box doesn’t add up. Ask whoever sent it for a new one.");
  // Whoever opens a contract writes its first record, and could hide seats of their own in it.
  if (!title || people < FEWEST || people > MOST || needed < 2 || needed > MOST_NEEDED || needed >= people || unused + seated !== people || envelopes.length > seated || !hidesNothing(record.seats)) throw wrong;
  for (const key of [record.reader, record.lock]) await publicKey(key).catch(() => { throw wrong; });
  return { address, title, reads: reads || "The reader", people, needed, closes, closed: now >= closes, seated, envelopes, reader: record.reader, lock: record.lock, check: record.check, record };
}
export const isUnused = ({ record }, code) => record.invitations.member(code);
export const hasSeat = ({ record }, secret) => Boolean(placeOf(record.seats, secret));
export const hasPut = ({ record }, secret) => record.envelopes.member(envelopeStamp(secret));

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ title, people, needed, closes, reader, lock, check, invitations }) => [title, people, needed, closes, reader, lock, check, Object.assign(Array(MOST).fill(0n), [...invitations].slice(0, MOST))];
