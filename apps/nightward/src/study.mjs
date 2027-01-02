// A real study as the person who asks, the people who answer and whoever holds the data see it.
// On the network the questions are locked bytes, and an answer sits behind a number that says
// nothing about whose it is.
import { CompactTypeField, CompactTypeVector, transientHash } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/real-consent/contract/index.js";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];
export { ledger };
export const { invitationCode, seatCode, dataCode } = pureCircuits;
export const FEWEST = 2, MOST = 24, USES = 4;

/** Where a seat is, as the proof needs it. Undefined if it isn't there. */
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
const big = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);
/** A number nobody can guess, for an invitation or a seat. */
export const newSecret = () => big(crypto.getRandomValues(new Uint8Array(31)));
export const newLinkKey = () => crypto.getRandomValues(new Uint8Array(32));
export const tidy = (text) => text.normalize("NFKC").trim().replace(/\s+/g, " ");
/** What the constructor wants: a code for every invitation, and zeros after them. */
export const codesFor = (secrets) => Array.from({ length: MOST }, (_, i) => i < secrets.length ? invitationCode(secrets[i]) : 0n);

const lines = (text) => text.split("\n").map(tidy).filter(Boolean);
/** The names somebody typed, one on each line. They never leave the browser. */
export function readNames(text) {
  const names = lines(text);
  if (names.length < FEWEST) throw new Error("Ask at least two people. With one person, everybody knows whose answer it is.");
  if (names.length > MOST) throw new Error(`That’s ${names.length} names. One study holds ${MOST}.`);
  return names;
}
/** What the asker wants to do with the data, one thing on each line. */
export function readUses(text) {
  const uses = lines(text);
  if (!uses.length) throw new Error("Say what you want to do with the data.");
  if (uses.length > USES) throw new Error(`That’s ${uses.length} things. Ask about ${USES} at most.`);
  if (new Set(uses).size !== uses.length) throw new Error("You’re asking the same thing twice.");
  return uses;
}

// ---- Locked with the link -------------------------------------------------------------

const ROOM = 512, IV = 12, TAG = 16;
const keyOf = async (link) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("nightward:study:v1"), ...link])), "AES-GCM", false, ["encrypt", "decrypt"]);
export async function lockAbout({ title, uses }, link) {
  const named = tidy(title), plain = new Uint8Array(ROOM - IV - TAG), bytes = utf8.encode(JSON.stringify([named, ...uses])), iv = crypto.getRandomValues(new Uint8Array(IV));
  if (!named) throw new Error("Give the study a name first.");
  if (bytes.length > plain.length) throw new Error("That’s too much text. Make the name or the questions shorter.");
  plain.set(bytes);
  return new Uint8Array([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(link), plain))]);
}
async function unlockAbout(bytes, link) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, IV) }, await keyOf(link), bytes.slice(IV));
  return new TextDecoder("utf-8", { fatal: true }).decode(plain).replace(/\0+$/, "");
}

// ---- The code on the data -----------------------------------------------------------------

// Nothing that looks like something else when somebody reads it out.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** The long number on the network, as six letters and digits that fit on a sticker. */
export async function shortCode(address, number) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8.encode(`nightward:sticker:v1:${address}:${number}`)));
  let left = big(bytes.slice(0, 16)), code = "";
  for (let i = 0; i < 6; i++) { code += LETTERS[Number(left % 31n)]; left /= 31n; }
  return code;
}
export const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
export const readCode = (typed) => typed.toUpperCase().replace(/[\s-]/g, "");

/** Everything the page can see. now: seconds. Throws if the link is for another study, or the study isn't what it says. */
export async function readStudy(record, { address, link }, now = Math.floor(Date.now() / 1000)) {
  const size = Number(record.size), ends = Number(record.ends), unused = Number(record.invitations.size()), taken = Number(record.seats.firstFree()), said = Number(record.said), answers = [];
  let text, title, uses;
  try { text = await unlockAbout(record.about, link); } catch (error) { throw new Error("This link doesn’t belong to this study. Ask for a new one, and copy all of it.", { cause: error }); }
  const wrong = () => new Error("Something in this study doesn’t add up. Ask whoever sent it for a new one.");
  try { [title, ...uses] = JSON.parse(text); } catch { throw wrong(); }
  for (const [number, yes] of record.answers) answers.push({ number, code: await shortCode(address, number), yes: yes.slice(0, uses.length) });
  // Whoever opens a contract writes its first record, and could hide seats or answers of their own in it.
  if (![title, ...uses].every((each) => typeof each === "string" && each) || !uses.length || uses.length > USES || size < FEWEST || size > MOST || unused + taken !== size || answers.length > taken || said < answers.length || (!answers.length && said) || !hidesNothing(record.seats)) throw wrong();
  return { title, uses, size, ends, over: now >= ends, taken, said, answers: answers.sort((a, b) => a.code < b.code ? -1 : 1), record };
}
export const isUnused = ({ record }, invitation) => record.invitations.member(invitationCode(invitation));
export const hasSeat = ({ record }, secret) => Boolean(placeOf(record.seats, secret));
/** What somebody's answer is now: a yes or no for each of the four places. Undefined if they haven't answered. */
export const answerOf = ({ record }, secret) => { const number = dataCode(secret); return record.answers.member(number) ? record.answers.lookup(number) : undefined; };

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ about, size, ends, invitations }) => [about, size, ends, Object.assign(Array(MOST).fill(0n), [...invitations].slice(0, MOST))];
