import * as ledger from "@midnightntwrk/ledger-v9";
import { toHex } from "../src/lib/codec.mjs";

export { ledger };
export const NIGHT = ledger.nativeToken().raw;
const far = () => new Date(Date.UTC(2030, 0, 1));
const pack = (tx) => ({ hex: toHex(tx.serialize()), tx });
const prove = (intent, network = "preview", offer) => pack(ledger.Transaction.fromParts(network, offer, undefined, intent).mockProve());

export function payment({ value = 25_000_000n, owner = ledger.sampleUserAddress(), network = "preview" } = {}) {
  const intent = ledger.Intent.new(far());
  intent.guaranteedUnshieldedOffer = ledger.UnshieldedOffer.new([], [{ value, owner, type: NIGHT }], []);
  return { ...prove(intent, network), owner };
}
export function deploy() {
  return prove(ledger.Intent.new(far()).addDeploy(new ledger.ContractDeploy(new ledger.ContractState())));
}
export function maintenance() {
  return prove(ledger.Intent.new(far()).addMaintenanceUpdate(new ledger.MaintenanceUpdate(ledger.sampleContractAddress(), [], 0n)));
}
export function shieldedPayment(value = 5n) {
  const coin = ledger.createShieldedCoinInfo(ledger.shieldedToken().raw, value);
  const output = ledger.ZswapOutput.new(coin, 0, ledger.sampleCoinPublicKey(), ledger.sampleEncryptionPublicKey());
  return prove(undefined, "preview", ledger.ZswapOffer.fromOutput(output));
}
// The payment sits in a segment that no intent mentions.
export function strayPayment(value = 33n) {
  const coin = ledger.createShieldedCoinInfo(ledger.shieldedToken().raw, value);
  const output = ledger.ZswapOutput.new(coin, 7, ledger.sampleCoinPublicKey(), ledger.sampleEncryptionPublicKey());
  const tx = ledger.Transaction.fromParts("preview", undefined, undefined, ledger.Intent.new(far()));
  tx.fallibleOffer = new Map([[7, ledger.ZswapOffer.fromOutput(output)]]);
  return pack(tx.mockProve());
}
// The site lists a coin of the person's for the wallet to sign. Inputs and
// outputs match, so the transaction looks as if it costs nothing.
export function coinTheft({ value = 50_000_000n, change = 0n, signed = false } = {}) {
  const key = ledger.sampleSigningKey();
  const owner = ledger.signatureVerifyingKey(key);
  const input = { value, owner, type: NIGHT, intentHash: "ab".repeat(32), outputNo: 0 };
  const outputs = [{ value: value - change, owner: ledger.sampleUserAddress(), type: NIGHT }];
  if (change) outputs.push({ value: change, owner: ledger.addressFromKey(owner), type: NIGHT });
  const intent = ledger.Intent.new(far());
  const signatures = signed ? [new ledger.SignatureEnabled(ledger.signData(key, new Uint8Array(4)))] : [];
  intent.guaranteedUnshieldedOffer = ledger.UnshieldedOffer.new([input], outputs.sort((a, b) => (a.owner < b.owner ? -1 : 1)), signatures);
  return prove(intent);
}
// Pays in segment 1 or up front, and gains a coin in segment 1.
export function splitTrade(paySegment) {
  const intent = ledger.Intent.new(far());
  const key = ledger.sampleSigningKey();
  const coin = { value: 9n, owner: ledger.signatureVerifyingKey(key), type: "11".repeat(32), intentHash: "cd".repeat(32), outputNo: 0 };
  const price = [{ value: 5n, owner: ledger.sampleUserAddress(), type: NIGHT }];
  const signatures = [new ledger.SignatureEnabled(ledger.signData(key, new Uint8Array(4)))];
  intent.fallibleUnshieldedOffer = ledger.UnshieldedOffer.new([coin], paySegment ? price : [], signatures);
  if (!paySegment) intent.guaranteedUnshieldedOffer = ledger.UnshieldedOffer.new([], price, []);
  return prove(intent);
}
export function dustRedirect() {
  const key = ledger.sampleSigningKey();
  const intent = ledger.Intent.new(far());
  const registration = new ledger.DustRegistration("signature", ledger.signatureVerifyingKey(key), ledger.sampleDustSecretKey().publicKey, 0n);
  intent.dustActions = new ledger.DustActions("signature", "pre-proof", new Date(), [], [registration]);
  return prove(intent);
}
export const sampleTransactions = () => ({ drain: payment({ value: 4_200_000_000n }), deploy: deploy(), stray: strayPayment(), theft: coinTheft({ value: 4_200_000_000n }) });
// A contract call without its proof: the ledger only creates real proofs with
// the contract's keys, and decoding does not depend on them.
export function contractCall(name, { address = ledger.sampleContractAddress(), pays } = {}) {
  const value = { value: [new Uint8Array()], alignment: [{ tag: "atom", value: { tag: "field" } }] };
  const call = new ledger.ContractCallPrototype(address, name, new ledger.ContractOperation(), undefined, undefined, [], value, value, ledger.communicationCommitmentRandomness(), name);
  const intent = ledger.Intent.new(far()).addCall(call);
  if (pays) intent.guaranteedUnshieldedOffer = ledger.UnshieldedOffer.new([], [{ value: pays, owner: ledger.sampleUserAddress(), type: NIGHT }], []);
  return pack(ledger.Transaction.fromParts("preview", undefined, undefined, intent));
}
