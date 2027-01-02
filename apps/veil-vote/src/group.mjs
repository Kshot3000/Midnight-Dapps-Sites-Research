// A group's vote as its voters see it. On the network the question and the names are
// locked bytes, and a vote is a point on a curve that means nothing on its own.
// Everything here is worked out from those with the vote's link.
import { ecAdd, ecMulGenerator, ecNeg } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/group-vote/contract/index.js";

const given = (name) => ({ privateState }) => [privateState, privateState[name]];
export const contract = new Contract({ seatSecret: given("seatSecret"), choice: given("choice") });
export { ledger };
export const { seatKey, weight } = pureCircuits;
export const FEWEST = 3, MOST = 16;

const utf8 = new TextEncoder();
const big = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);
/** A seat's secret: a number nobody can guess, smaller than the curve's order. */
export const newSecret = () => big(crypto.getRandomValues(new Uint8Array(31)));
export const newLinkKey = () => crypto.getRandomValues(new Uint8Array(32));
export const tidy = (text) => text.normalize("NFKC").trim().replace(/\s+/g, " ");

// ---- Locked with the link -------------------------------------------------------------

const IV = 12, TAG = 16;
const keyOf = async (link) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("veil-vote:group:v1"), ...link])), "AES-GCM", false, ["encrypt", "decrypt"]);
async function lock(text, room, link, sorry) {
  const plain = new Uint8Array(room - IV - TAG), bytes = utf8.encode(text), iv = crypto.getRandomValues(new Uint8Array(IV));
  if (bytes.length > plain.length) throw new Error(sorry);
  plain.set(bytes);
  return new Uint8Array([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(link), plain))]);
}
async function unlock(bytes, link) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, IV) }, await keyOf(link), bytes.slice(IV));
  return new TextDecoder("utf-8", { fatal: true }).decode(plain).replace(/\0+$/, "");
}
export function lockName(name, link) {
  if (!tidy(name)) throw new Error("Type your name first.");
  return lock(tidy(name), 96, link, "That name is too long. Use up to 64 letters.");
}
export function lockQuestion(question, answers, link) {
  const asked = tidy(question), choices = answers.map(tidy).filter(Boolean);
  if (!asked) throw new Error("Type your question first.");
  if (choices.length < 2) throw new Error("A vote needs at least two answers.");
  if (new Set(choices.map((choice) => choice.toLowerCase())).size < choices.length) throw new Error("Two of your answers are the same.");
  return lock(JSON.stringify([asked, ...choices]), 512, link, "That’s too long. Make the question or the answers shorter.");
}

// ---- Counting ---------------------------------------------------------------------------

const ZERO = ecMulGenerator(0n);
const samePoint = (a, b) => a.x === b.x && a.y === b.y;
const sum = (points) => points.reduce((all, point) => ecAdd(all, point), ZERO);
/** How many votes each answer got, from the locked votes added up. Undefined if the locks didn't cancel out. */
export function countUp(total, answers, votes) {
  const steps = Array.from({ length: answers }, (_, i) => ecMulGenerator(weight(BigInt(i))));
  const search = (answer, left, point, counts) => {
    if (answer === answers - 1) {
      for (let i = 0; i < left; i++) point = ecAdd(point, steps[answer]);
      return samePoint(point, total) ? [...counts, left] : undefined;
    }
    for (let count = 0; count <= left; count++) {
      const found = search(answer + 1, left - count, point, [...counts, count]);
      if (found) return found;
      point = ecAdd(point, steps[answer]);
    }
    return undefined;
  };
  return search(0, votes, ZERO, []);
}

const NOT_RIGHT = "Something in this vote doesn’t add up, so your vote might not stay secret. Ask for a new link.";

/** Everything a voter can see. now: seconds. Throws if the link is for another vote, or the vote isn't what it says. */
export async function readVote(record, link, now = Math.floor(Date.now() / 1000)) {
  const size = Number(record.size), joined = Number(record.joined), deadline = Number(record.deadline);
  let question, answers, names;
  try { [question, ...answers] = JSON.parse(await unlock(record.question, link)); } catch (error) { throw new Error("This link doesn’t belong to this vote. Ask for a new one, and copy all of it.", { cause: error }); }
  if (answers.length !== Number(record.answers) || ![question, ...answers].every((text) => typeof text === "string" && text)) throw new Error(NOT_RIGHT);

  // A seat's lock is made from the other seats' keys, so those have to add up.
  let before = ZERO;
  const seats = [];
  for (let number = 0; number < joined; number++) {
    const seat = record.seats.member(BigInt(number)) && record.seats.lookup(BigInt(number));
    if (!seat || !samePoint(seat.before, before)) throw new Error(NOT_RIGHT);
    before = ecAdd(before, seat.key);
    seats.push({ number, key: seat.key });
  }
  if (!samePoint(record.keys, before) || joined < 1 || joined > size) throw new Error(NOT_RIGHT);
  // Anybody with the link can write a name that isn't one. That's no reason to hide the seat.
  names = await Promise.all(seats.map(({ number }) => unlock(record.seats.lookup(BigInt(number)).name, link).catch(() => "")));
  for (const seat of seats) Object.assign(seat, { name: names[seat.number] || `Seat ${seat.number + 1}`, voted: record.ballots.member(BigInt(seat.number)), released: record.released.member(BigInt(seat.number)) });

  const ready = joined === size, ended = now >= deadline;
  const voters = seats.filter(({ voted }) => voted), missing = seats.filter(({ voted }) => !voted);
  // Whoever opens a contract writes its first record. Nobody can have voted before everyone is here.
  if (!ready && (!record.ballots.isEmpty() || !record.released.isEmpty())) throw new Error(NOT_RIGHT);
  const everybody = ready && !missing.length, without = ready && ended && !everybody && voters.length >= FEWEST;
  let counts;
  if (everybody || (without && voters.every(({ released }) => released))) {
    const locked = sum(voters.map(({ number }) => record.ballots.lookup(BigInt(number)))), out = without ? sum(voters.map(({ number }) => record.released.lookup(BigInt(number)))) : ZERO;
    counts = countUp(ecAdd(locked, ecNeg(out)), answers.length, voters.length);
    if (!counts) throw new Error("The votes don’t add up, so there is no result. Ask the same thing in a new vote.");
  }
  // joining, voting, releasing (somebody missed it), done, or over without a result
  const stage = counts ? "done" : !ready ? ended ? "over" : "joining" : !ended ? "voting" : without ? "releasing" : "over";
  return { question, answers, size, deadline, seats, voters, missing, ready, stage, counts };
}

/** Which seat this browser's secret belongs to, if any. */
export const seatFor = (vote, secret) => secret && vote.seats.find(({ key }) => samePoint(key, seatKey(secret)));

/** What a contract was started with, read back from its first record. */
export const startedWith = ({ question, answers, size, deadline, seats }) => [question, answers, size, deadline, seats.lookup(0n).key, seats.lookup(0n).name];
