// A ballot that somebody started, as everybody's browser works it out. The contract
// only checks what is secret. What is public is checked here, by everyone who looks:
// which sign-ins are real, what they count for, and what the locked votes add up to.
// The same record always gives the same answer.
import { ecAdd, ecMulGenerator, ecNeg } from "@midnight-ntwrk/compact-runtime";
import { ed25519 } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { MAINNET, TESTNET, keyHash, signInText, signedBytes } from "./cardano.mjs";
import { CHOICES } from "./choices.mjs";
import { LISTS, weightOf } from "./lists.mjs";
import { ballotMarker, rollLine, rollNode, ticketFor } from "./open-contract.mjs";
import { countUp, publicKeyOf, unlock } from "./tally.mjs";

const DEPTH = 12;
export const MOST = 2 ** DEPTH;
// Two votes would tell each of the two what the other one chose.
export const FEWEST = 3;

// ---- What a ballot asks, and of whom -------------------------------------------------

export const tidy = (text) => text.normalize("NFKC").trim().replace(/\s+/g, " ");
/**
 * { question, list, byAda, least }. list: a key of LISTS. least: the smallest size that may vote, as a number for weightOf.
 * Throws when something is off, so that a link can be passed in as it came.
 */
export function checkTerms({ question, list, byAda, least }) {
  if (typeof question !== "string" || !question || question !== tidy(question) || question.length > 200) throw new Error("The question should be 1 to 200 letters long.");
  const known = Object.hasOwn(LISTS, list) && LISTS[list];
  if (!known || typeof byAda !== "boolean" || !Number.isInteger(least) || least < known.least || least > 24 || (!known.fingerprint && (byAda || least !== known.least))) throw new Error("This ballot’s rules aren’t ones this page knows.");
  return { question, list, byAda, least };
}
/** The contract keeps this fingerprint, so nobody can swap the words or the rules later. */
export const termsId = ({ question, list, byAda, least }) => sha256(utf8ToBytes(JSON.stringify(["veilvote:terms:v2", question, list, LISTS[list].fingerprint ?? "", byAda, least])));

// ---- Who signed in ---------------------------------------------------------------------

const toBig = (bytes) => BigInt(`0x${bytesToHex(bytes)}`);
const known = new Map();

/** Whose wallet signed this, or nothing if the signature isn't right. { tag, hash }. */
export function signerOf({ key, r, s, lace, ticket }, address, tags = [MAINNET, TESTNET]) {
  const hash = keyHash(key), text = signInText(address, ticket), signature = concatBytes(r, s);
  for (const tag of tags) {
    try { if (ed25519.verify(signature, signedBytes({ tag, hash }, text, lace).bytes, key, { zip215: false })) return { tag, hash }; } catch { /* Not a key at all. */ }
  }
  return undefined;
}

/**
 * Goes through everything that was posted. find(hash) gives a wallet's size in the list, or nothing.
 * voters: one for each wallet, in the roll's order. refused: how many posts don't count.
 */
export async function readVoters(signIns, { address, terms, find }) {
  const { tag } = LISTS[terms.list], wallets = new Map();
  let refused = 0;
  for (const [id, post] of signIns) {
    const name = `${address}:${id}`;
    if (!known.has(name)) known.set(name, signerOf(post, address, tag ? [tag] : undefined));
    const who = known.get(name), size = who && (LISTS[terms.list].fingerprint ? await find(who.hash) : terms.least);
    if (size === undefined || size < terms.least) { refused++; continue; }
    const ticket = bytesToHex(post.ticket), wallet = bytesToHex(who.hash), before = wallets.get(wallet);
    // One ticket for each wallet. If it signed two, everybody takes the same one.
    if (!before || ticket < before.ticket) wallets.set(wallet, { ...who, ticket, weight: terms.byAda ? weightOf(size) : 1n });
    if (before) refused++;
  }
  const order = ({ ticket, hash }) => ticket + bytesToHex(hash);
  const voters = [...wallets.values()].sort((a, b) => (order(a) < order(b) ? -1 : 1));
  return { voters: voters.slice(0, MOST), refused: refused + Math.max(0, voters.length - MOST) };
}

const EMPTY = [0n];
for (let depth = 0; depth < DEPTH; depth++) EMPTY.push(rollNode(EMPTY[depth], EMPTY[depth]));
/** The hash tree of everybody who may vote. A vote names its root and proves a path to it. */
export function buildRoll(voters) {
  const levels = [voters.map(({ ticket, weight }) => rollLine(Uint8Array.from(ticket.match(/../g), (pair) => parseInt(pair, 16)), weight))];
  for (let depth = 0; depth < DEPTH; depth++) {
    const below = levels[depth];
    levels.push(Array.from({ length: Math.ceil(below.length / 2) }, (_, i) => rollNode(below[2 * i], below[2 * i + 1] ?? EMPTY[depth])));
  }
  return {
    root: levels[DEPTH][0] ?? EMPTY[DEPTH],
    path: (index) => {
      const right = Array.from({ length: DEPTH }, (_, depth) => (index >> depth) % 2 === 1);
      return { siblings: right.map((_, depth) => levels[depth][(index >> depth) ^ 1] ?? EMPTY[depth]), right };
    },
  };
}
/** What a ticket's secret lets somebody vote with: its place in the roll and its weight. */
export function placeOf(voters, secret) {
  const ticket = bytesToHex(ticketFor(secret));
  // Somebody may have signed a copy of this ticket too. The heaviest one is as good as any.
  return voters.map((voter, index) => ({ ...voter, index })).filter((voter) => voter.ticket === ticket).sort((a, b) => Number(b.weight - a.weight))[0];
}

// ---- The locked votes ----------------------------------------------------------------------

const samePoint = (a, b) => a.x === b.x && a.y === b.y;
const ZERO = ecMulGenerator(0n);
const PARTS = ["hint", "spare", "body"];
/** Adds up the votes that were proved against this roll. */
export const addVotes = (ballots) => CHOICES.map((_, k) => Object.fromEntries(PARTS.map((part) => [part, ballots.reduce((sum, { answers }) => ecAdd(sum, answers[k][part]), ZERO)])));

/** The totals, once two keepers have opened this very sum. Otherwise nothing. most: what all votes together can be worth. */
export function readTotals(sums, opened, { most, unit = 1n }) {
  const slots = [0n, 1n, 2n].filter((slot) => opened.get(slot)?.hints.every((hint, k) => samePoint(hint, sums[k].hint))).slice(0, 2);
  if (slots.length < 2) return undefined;
  const [first, second] = slots.map((slot) => opened.get(slot).parts);
  return Object.fromEntries(CHOICES.map((choice, k) => [choice, countUp(ecAdd(sums[k].body, ecNeg(unlock(slots, sums[k].spare, first[k], second[k]))), most, unit)]));
}

/**
 * Everything there is to see. record: the contract's public state. now: seconds.
 * stage: "signing", "keepers" (time to vote, but a keeper is missing), "voting", "opening" (the keepers' turn), "done" or "over" (no result).
 */
export async function readBallot(record, { address, terms, find, now = Math.floor(Date.now() / 1000) }) {
  if (bytesToHex(record.terms) !== bytesToHex(termsId(terms))) throw new Error("This link doesn’t belong to this ballot. Ask for a new one, and copy all of it.");
  const signInEnds = Number(record.signInEnds), votingEnds = Number(record.votingEnds);
  const { voters, refused } = await readVoters([...record.signIns], { address, terms, find });
  const keepers = new Map(record.keepers), roll = now < signInEnds ? undefined : buildRoll(voters);
  const ballots = roll ? [...record.ballots].filter(([, ballot]) => ballot.roll === roll.root).map(([marker, ballot]) => ({ marker, ...ballot })) : [];
  const view = { signInEnds, votingEnds, voters, refused, keepers, roll, ballots, sums: undefined, opened: new Set(), totals: undefined };
  if (now < signInEnds) return { ...view, stage: "signing" };
  const ready = keepers.size === 3;
  if (now < votingEnds) return { ...view, stage: !voters.length ? "over" : ready ? "voting" : "keepers" };
  if (!ready || ballots.length < FEWEST) return { ...view, stage: "over" };
  view.sums = addVotes(ballots);
  const opened = new Map(record.opened);
  for (const [slot, { hints }] of opened) if (hints.every((hint, k) => samePoint(hint, view.sums[k].hint))) view.opened.add(Number(slot));
  const weights = voters.map(({ weight }) => weight), shared = (a, b) => (b ? shared(b, a % b) : a);
  view.totals = readTotals(view.sums, opened, { most: weights.reduce((sum, weight) => sum + weight), unit: weights.reduce(shared) });
  return { ...view, stage: view.totals ? "done" : "opening" };
}

/** Which of the three keys this browser holds, if any. */
export const keeperSlot = ({ keepers }, secret) => secret === undefined ? undefined : [...keepers].find(([, key]) => samePoint(key, publicKeyOf(secret)))?.[0];
export const hasVoted = ({ ballots }, secret) => { const marker = ballotMarker(secret); return ballots.some((ballot) => ballot.marker === marker); };
