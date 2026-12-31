// Everything the contract asks its caller for, and its public state as plain
// values. Shared by the page, the tests and the testnet run.
import { jubjubSampleScalar } from "@midnight-ntwrk/compact-runtime";
import { pureCircuits } from "../managed/underpaid/contract/index.js";
import { fromHex, toHex } from "./hex.mjs";

export const { inviteKey, openerKey, sealPay, speakingMark } = pureCircuits;
export const STAGES = ["seating", "adding", "done"];
export const CLAIMS = [0, 10, 20];
export const MOST_SEATS = 100;

export const randomBytes = () => crypto.getRandomValues(new Uint8Array(32));

/** What one person keeps on their own device. The pay is a whole yearly amount. */
export const newSeat = (pay) => ({ secret: randomBytes(), scalar: jubjubSampleScalar(), pay: BigInt(pay) });

/** The members tree holds the seal as 32 bytes, lowest byte first. */
export function memberEntry(sealedPay) {
  const bytes = new Uint8Array(32);
  for (let i = 0, rest = sealedPay; i < 32; i++, rest >>= 8n) bytes[i] = Number(rest & 255n);
  return bytes;
}

const needed = (value, what) => {
  if (value === undefined) throw new Error(`${what} is missing.`);
  return value;
};

/** Private state: { opener?, invite?, seat?: { secret, scalar, pay }, entryNumber? }. */
export const witnesses = {
  openerSecret: ({ privateState }) => [privateState, needed(privateState.opener, "The opener's secret")],
  inviteCode: ({ privateState }) => [privateState, needed(privateState.invite, "The invite")],
  seatSecret: ({ privateState }) => [privateState, needed(privateState.seat, "Your seat").secret],
  seatScalar: ({ privateState }) => [privateState, needed(privateState.seat, "Your seat").scalar],
  yearlyPay: ({ privateState }) => [privateState, needed(privateState.seat, "Your seat").pay],
  memberPath: ({ privateState, ledger }, entry) => [privateState, findPath(ledger.members, entry)],
};

/**
 * The way from one entry up to the root. The tree holds entries unhashed and
 * cannot search them, but every path starts with the entry next door.
 */
function findPath(members, entry) {
  const sealedPay = entry.reduceRight((sum, byte) => (sum << 8n) + BigInt(byte), 0n);
  const places = members.firstFree();
  for (let place = 0n; place < places; place++) {
    if (members.pathForLeaf(place ^ 1n, entry).path[0].sibling.field === sealedPay) return members.pathForLeaf(place, entry);
  }
  throw new Error("You did not add your pay to this group.");
}

/** One group as plain values, or undefined. */
export function readGroup(state, id) {
  if (!state.groups.member(id)) return undefined;
  const g = state.groups.lookup(id);
  const seats = Array.from({ length: Number(g.seats) }, (_, number) => {
    const seat = state.seats.lookup({ group: id, number: BigInt(number) });
    return { number, key: seat.key, sealedPay: seat.sealedPay, added: seat.added };
  });
  const claims = Object.fromEntries(CLAIMS.map((percent) => {
    const claim = { group: id, percentBelow: BigInt(percent) };
    return [percent, state.claims.member(claim) ? Number(state.claims.lookup(claim).read()) : 0];
  }));
  return {
    id: toHex(id), opener: g.opener, invite: g.invite, stage: STAGES[g.stage],
    lowest: Number(g.lowest), highest: Number(g.highest), seats, added: Number(g.added),
    lockedSum: g.lockedSum, total: Number(g.total), claims,
  };
}

export const readGroups = (state) => [...state.groups].map(([id]) => readGroup(state, id));

/** Where a seat's owner sits in the list, or -1. */
export const seatNumber = (group, seat) => {
  const seal = sealPay(fromHex(group.id), seat.secret, seat.pay);
  return group.seats.findIndex(({ sealedPay }) => sealedPay === seal);
};
