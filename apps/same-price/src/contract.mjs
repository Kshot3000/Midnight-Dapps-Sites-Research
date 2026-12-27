// Everything the contract asks its caller for, and the names it uses. Shared
// by the page's practice mode, the tests and the testnet run.
import { pureCircuits } from "../managed/same-price/contract/index.js";
import { reductions, toBig } from "./rsa.mjs";

export const { answerTag, claimId, comparisonId, organiserKey, receiptFingerprint, emailDigest, sealEntry } = pureCircuits;
export const BARS = 20;

const encode = (text) => new TextEncoder().encode(text);
export const shopId = (domain) => {
  const bytes = encode(domain);
  if (!bytes.length || bytes.length > 32) throw new Error("A shop's domain must be 1 to 32 bytes long.");
  const id = new Uint8Array(32);
  id.set(bytes);
  return id;
};
export const shopName = (id) => new TextDecoder().decode(id).replace(/\0+$/, "");
export const text = (bytes) => new TextDecoder().decode(bytes);

export const detailsOf = ({ shop, item, month, cents }) => ({ shop: shopId(shop), item: encode(item), month: encode(month), cents: BigInt(cents) });
export const comparisonOf = ({ shop, item, month, lowCents, stepCents }) => ({
  shop: shopId(shop), item: encode(item), month: encode(month), lowCents: BigInt(lowCents), stepCents: BigInt(stepCents),
});
export const barFor = (cents, { lowCents, stepCents }) => Math.min(BARS - 1, Math.max(0, Math.floor((Number(cents) - Number(lowCents)) / Number(stepCents))));

export const proofInput = ({ signedHeaders, signature }) => ({ signedHeaders, signature: toBig(signature) });

const needed = (value, what) => {
  if (value === undefined) throw new Error(`${what} is missing.`);
  return value;
};

/** Private state: { organiserSecret?, email?, secret?, details? }. Nothing here leaves the device. */
export const witnesses = {
  organiserSecret: ({ privateState }) => [privateState, needed(privateState.organiserSecret, "The organiser's secret")],
  signedHeaders: ({ privateState }) => [privateState, needed(privateState.email, "The signed email").signedHeaders],
  signature: ({ privateState }) => [privateState, needed(privateState.email, "The signed email").signature],
  reductions: ({ privateState }, modulus) => [privateState, reductions(needed(privateState.email, "The signed email").signature, modulus)],
  receiptSecret: ({ privateState }) => [privateState, needed(privateState.secret, "The receipt's secret")],
  receiptDetails: ({ privateState }) => [privateState, needed(privateState.details, "The receipt")],
  entryPath: ({ privateState, ledger }, entry) => {
    const path = ledger.entries.findPathForLeaf(entry);
    if (!path) throw new Error("Your receipt has not been added yet.");
    return [privateState, path];
  },
};

/** The public state as plain values, for showing and comparing. */
export function readLedger(state) {
  const comparisons = [...state.comparisons].map(([id, value]) => ({
    id, shop: shopName(value.shop), item: text(value.item), month: text(value.month),
    lowCents: Number(value.lowCents), stepCents: Number(value.stepCents),
    counts: Array.from({ length: BARS }, (_, index) => {
      const key = { comparison: id, index: BigInt(index) };
      return state.bars.member(key) ? Number(state.bars.lookup(key).read()) : 0;
    }),
  }));
  const claims = [...state.claims].map(([id, value]) => ({
    id, comparison: value.comparison, overCents: Number(value.overCents), needed: Number(value.needed),
    supporters: Number(state.supporters.lookup(id).read()),
  }));
  return { comparisons, claims, receipts: Number(state.entryCount), shops: [...state.shopKeys].map(([id]) => shopName(id)) };
}
