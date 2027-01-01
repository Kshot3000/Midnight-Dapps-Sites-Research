// Practice receipts that are already in the open contract, so a visitor can
// answer with one right away. Their secrets come from a public number on
// purpose: a visitor borrows one. With your own receipt only you know the secret.
import { answerTag, barFor, claimId, comparisonId, comparisonOf, detailsOf, sealEntry } from "./contract.mjs";
import { readEmail, readReceipt } from "./email.mjs";

export async function borrowedSecret(seed, index) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`sameprice:practice-receipt:v1:${seed}:${index}`)));
}

/** Every practice receipt of the open contract's shop, whether it has been added yet or not. */
export function practiceReceipts(open, { shops }) {
  const shop = shops.find(({ domain }) => domain === open.shop);
  return Promise.all([shop.you, ...shop.others].map(async (raw, index) => {
    const receipt = readReceipt(await readEmail(raw)), details = detailsOf(receipt), secret = await borrowedSecret(open.seed, index);
    return { index, raw, receipt, details, secret, entry: sealEntry(secret, details) };
  }));
}

/** The question people answer now: the newest round. New rounds let the same receipts be used again. */
export function currentRound(open, { shops, month }) {
  const { item } = shops.find(({ domain }) => domain === open.shop), round = open.rounds.at(-1);
  const comparison = comparisonId(comparisonOf({ shop: open.shop, item, month, ...round }));
  return { ...round, comparison, claim: claimId({ comparison, overCents: BigInt(round.overCents), needed: BigInt(round.needed) }) };
}

/** What a receipt can still do in this round, going by the public record. */
export function whatIsLeft(receipt, round, state) {
  const bar = barFor(receipt.receipt.cents, round);
  return {
    ...receipt, bar,
    added: state.entries.findPathForLeaf(receipt.entry) !== undefined,
    counted: state.usedAnswers.member(answerTag(receipt.secret, round.comparison)),
    joined: state.usedAnswers.member(answerTag(receipt.secret, round.claim)),
    canJoin: receipt.receipt.cents > round.overCents,
  };
}
