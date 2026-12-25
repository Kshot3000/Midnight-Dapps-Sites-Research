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
export function dustRedirect() {
  const key = ledger.sampleSigningKey();
  const intent = ledger.Intent.new(far());
  const registration = new ledger.DustRegistration("signature", ledger.signatureVerifyingKey(key), ledger.sampleDustSecretKey().publicKey, 0n);
  intent.dustActions = new ledger.DustActions("signature", "pre-proof", new Date(), [], [registration]);
  return prove(intent);
}
export const sampleTransactions = () => ({ drain: payment({ value: 4_200_000_000n }), deploy: deploy(), stray: strayPayment() });
// A contract call without its proof: the ledger only creates real proofs with
// the contract's keys, and decoding does not depend on them.
export function contractCall(name, { address = ledger.sampleContractAddress(), pays } = {}) {
  const value = { value: [new Uint8Array()], alignment: [{ tag: "atom", value: { tag: "field" } }] };
  const call = new ledger.ContractCallPrototype(address, name, new ledger.ContractOperation(), undefined, undefined, [], value, value, ledger.communicationCommitmentRandomness(), name);
  const intent = ledger.Intent.new(far()).addCall(call);
  if (pays) intent.guaranteedUnshieldedOffer = ledger.UnshieldedOffer.new([], [{ value: pays, owner: ledger.sampleUserAddress(), type: NIGHT }], []);
  return pack(ledger.Transaction.fromParts("preview", undefined, undefined, intent));
}
