// A circle as its members see it. On the network a seat is a hash and 192 locked
// bytes, and a payment is a hash, a time and whether it was late. Everything here
// is worked out from those with the circle's link.
import { holderKey, nameKey, numberSeal, paymentTag, receiptLeaf, rollOf, seatKey, termsKey } from "./contracts.mjs";

const utf8 = new TextEncoder();
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const big = (bytes) => BigInt(`0x${toHex(bytes) || "0"}`);
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const SEAT = new Uint8Array(32), NAME = 64, ROOM = 192 - 12 - 16;
SEAT.set(utf8.encode("circle:seat:v1"));
export const MOST = 6;

/** A number nobody can guess, small enough for the contract. */
export const secretNumber = () => big(crypto.getRandomValues(new Uint8Array(31)));
const tidy = (name) => name.normalize("NFKC").trim().replace(/\s+/g, " ");
function padded(text) {
  const bytes = utf8.encode(text), all = new Uint8Array(NAME);
  if (!bytes.length) throw new Error("Type a name first.");
  if (bytes.length > NAME) throw new Error("That name is too long. Use up to 64 letters.");
  all.set(bytes);
  return all;
}
export const titleBytes = (name) => padded(tidy(name));
/** The same name however somebody types it. */
export const nameBytes = (name) => padded(tidy(name).toLowerCase());
export const nameNumber = (name) => nameKey(nameBytes(name));
const words = (bytes) => new TextDecoder().decode(bytes).replace(/\0+$/, "");

const lockOf = async (link) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("circle:seats:v1"), ...fromHex(link.toString(16).padStart(64, "0"))])), "AES-GCM", false, ["encrypt", "decrypt"]);

/** What the contract keeps for a person who takes a seat, and what only their browser knows. wallet: its two public keys, in hex. */
export async function makeSeat({ name, secret, number, link, wallet }) {
  const plain = new Uint8Array(ROOM), iv = crypto.getRandomValues(new Uint8Array(12)), holder = holderKey(secret);
  plain.set(titleBytes(name));
  plain.set(fromHex(holder.toString(16).padStart(64, "0")), 64);
  plain.set(fromHex(wallet.coinPublicKey), 96);
  plain.set(fromHex(wallet.encryptionPublicKey), 128);
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await lockOf(link), plain));
  return { seat: seatOf({ name, holder, number, link, ...wallet }), note: new Uint8Array([...iv, ...locked]) };
}
const seatOf = ({ name, holder, number, link, coinPublicKey }) => ({ domain: SEAT, holder, name: nameNumber(name), wallet: { bytes: fromHex(coinPublicKey) }, number: BigInt(number), link });
export const sealNumber = (number, seat) => numberSeal(number, BigInt(seat));

const NOT_RIGHT = "Something in this circle doesn’t add up, so don’t pay into it. Ask for a new link.";
async function openSeat(record, number, link, lock) {
  try {
    const note = record.locked.lookup(number), plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: note.slice(0, 12) }, lock, note.slice(12)));
    const person = { number: Number(number), name: words(plain.slice(0, NAME)), holder: big(plain.slice(64, 96)), coinPublicKey: toHex(plain.slice(96, 128)), encryptionPublicKey: toHex(plain.slice(128, 160)) };
    const seat = seatOf({ ...person, number, link }), leaf = seatKey(seat);
    // The names come from a locked note, and the contract pays by the hash. They have to say the same.
    if (leaf !== record.seats.lookup(number) || !record.seatTree.findPathForLeaf(leaf)) throw new Error("Not the same.");
    return { ...person, seat, leaf };
  } catch (error) { throw new Error(NOT_RIGHT, { cause: error }); }
}

/** Everything a member can see. Throws if the link is for another circle, or the circle isn't what it says. */
export async function readCircle(record, { link, amount }) {
  if (termsKey(amount, link) !== record.terms) throw new Error("This link doesn’t belong to this circle. Ask for a new one, and copy all of it.");
  const size = Number(record.size), lock = await lockOf(link), started = record.startedAt > 0n;
  const seats = await Promise.all(Array.from({ length: Number(record.joined) }, (_, i) => openSeat(record, BigInt(i), link, lock)));
  const ready = seats.length === size, numbered = seats.filter(({ number }) => record.shown.member(BigInt(number)));
  // Whoever opens a contract writes its first record. Nobody can have drawn or paid before everyone is here.
  if (!ready && (started || record.total || numbered.length || !record.paid.isEmpty() || !record.answers.isEmpty() || record.receipts.firstFree())) throw new Error(NOT_RIGHT);
  const rounds = started ? seats.map((_, i) => {
    const receiver = (Number(record.first) + i) % size, due = Number(record.startedAt) + Number(record.pace) * (i + 1);
    const payments = seats.filter(({ number }) => number !== receiver).map(({ number }) => {
      const tag = paymentTag(link, BigInt(number), BigInt(i + 1));
      return { from: number, tag, ...record.paid.member(tag) && record.paid.lookup(tag) };
    });
    return { round: i + 1, receiver, due, payments };
  }) : [];
  return { title: words(record.title), size, pace: Number(record.pace), amount, link, seats, ready, started, shown: numbered.map(({ number }) => number), rounds };
}

/** Which seat this browser's secret belongs to, if any. */
export const seatFor = (circle, secret) => secret && circle.seats.find(({ holder }) => holder === holderKey(secret));

/** What the last person to show their number has to work out: how often the size goes into the draw. */
export const quotient = (record, number) => rollOf((record.total + number) % FIELD) / record.size;
const FIELD = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;

/** A member's receipts: every payment they made on time, oldest first. */
export function receiptsOf(circle, record, me) {
  return circle.rounds.flatMap(({ round, payments }) => {
    const made = payments.find(({ from }) => from === me.number);
    if (!made?.at || made.late) return [];
    const leaf = receiptLeaf(me.holder, me.seat.name, circle.amount, made.at, made.tag);
    return record.receipts.findPathForLeaf(leaf) ? [{ round, amount: circle.amount, at: made.at, tag: made.tag, leaf }] : [];
  }).sort((a, b) => Number(a.at - b.at));
}
/** The fewest receipts that reach the minimum, newest first, or undefined if up to six don't. */
export function choose(receipts, { minimum, since }) {
  const picked = [];
  for (const receipt of receipts.filter(({ at }) => at >= since).reverse()) {
    if (picked.length === MOST || picked.reduce((sum, { amount }) => sum + amount, 0n) >= minimum) break;
    picked.push(receipt);
  }
  return picked.length && picked.reduce((sum, { amount }) => sum + amount, 0n) >= minimum ? picked : undefined;
}
/** What the contract asks for: always six places. Each unused one shows the first receipt's path, which isn't counted. */
export const places = (record, picked) => Array.from({ length: MOST }, (_, i) => {
  const { amount, at, tag, leaf } = picked[i] ?? picked[0];
  return { used: i < picked.length, amount, at, tag, path: record.receipts.findPathForLeaf(leaf) };
});
/** The circle's first record, checked before somebody else joins: nothing may be hidden in the lists that only grow. */
export const isFresh = (record) => [...record.receipts.history()].length <= 1 && [...record.seatTree.history()].length <= Number(record.joined) + 1;
export { same };
