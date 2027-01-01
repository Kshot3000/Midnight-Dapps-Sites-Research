// Tickets that anyone may vote with in the open practice vote. Their secrets come
// from a public number on purpose: a visitor borrows one. In a real vote every
// voter makes their own and tells nobody.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { readStakeAddress } from "./cardano.mjs";
import { ballotMarker } from "./contract.mjs";

export const ticketSecret = (seed, index) => sha256(concatBytes(utf8ToBytes("veilvote:practice-ticket:v1:"), hexToBytes(seed), utf8ToBytes(`:${index}`)));

/** The tickets that have signed in and not voted yet. */
export function freeTickets(vote, state) {
  const signedIn = new Map([...state.signedIn].map(([hash, ada]) => [bytesToHex(hash), ada]));
  return vote.practiceVoters.flatMap(([address, listed], index) => {
    const ada = BigInt(listed);
    if (signedIn.get(bytesToHex(readStakeAddress(address).hash)) !== ada) return [];
    const secret = ticketSecret(vote.ticketSeed, index), marker = ballotMarker(secret);
    return state.ballots.member(marker) ? [] : [{ address, ada, secret, marker }];
  });
}
