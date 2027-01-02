// What the two sides of a job can work out from its secret number, and nobody
// else can: the locked coin, the delivery note and an offered split.
import { changeNonce, coinNonce, splitPad } from "./contracts.mjs";

const utf8 = new TextEncoder();
export const NOTE_ROOM = 100;

/** The coin the contract holds. left: the part of it that is still there once one side has collected its share. */
export const lockedCoin = (job, color, left) => ({ nonce: left ? changeNonce(coinNonce(job.nonce)) : coinNonce(job.nonce), color, value: left ?? job.amount });

const noteKey = async (job) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new Uint8Array([...utf8.encode("escrow:note:v2"), ...job.nonce])), "AES-GCM", false, ["encrypt", "decrypt"]);

/** Locks what the freelancer writes into the 128 bytes the contract has for it. */
export async function sealNote(job, text) {
  const words = utf8.encode(text);
  if (!words.length || words.length > NOTE_ROOM) throw new Error(`The note can have up to ${NOTE_ROOM} letters. Put the rest behind a link.`);
  const iv = crypto.getRandomValues(new Uint8Array(12)), padded = new Uint8Array(NOTE_ROOM);
  padded.set(words);
  return new Uint8Array([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await noteKey(job), padded))]);
}

/** Gives undefined for a note that wasn't locked with this job's number. */
export async function readNote(job, sealed) {
  try {
    const padded = await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(0, 12) }, await noteKey(job), sealed.slice(12));
    return new TextDecoder().decode(padded).replace(/\0+$/, "");
  } catch { return undefined; }
}

/** The freelancer's share in the open or agreed split. */
export const offeredShare = (job, { splitSeal, splitRound }) => splitSeal - splitPad(job.nonce, splitRound);

/**
 * Could the client's open offer be paid? The contract only takes offers that leave both sides something,
 * but whoever deploys it can write one in beforehand. Accepting more than is locked would freeze the money.
 */
export function soundOffer(job, state) {
  if (state.splitFrom !== 1n) return true;
  const share = offeredShare(job, state);
  return share > 0n && share < job.amount;
}

/** What one side gets when the job is over. Nothing while it still runs. */
export function dueTo(job, state, asFreelancer) {
  const phase = Number(state.phase);
  if (phase === 6) { const share = offeredShare(job, state); return asFreelancer ? share : job.amount - share; }
  return (phase === 4 && asFreelancer) || (phase === 5 && !asFreelancer) ? job.amount : 0n;
}
