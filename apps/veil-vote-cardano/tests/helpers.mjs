import MS from "@emurgo/cardano-message-signing-nodejs";
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { TESTNET, keyHash, readWalletAnswer, signInText } from "../src/cardano.mjs";
import { CHOICES, ticketFor } from "../src/contract.mjs";
import { openSimulator } from "../src/simulator.mjs";
import { buildSnapshot } from "../src/snapshot.mjs";
import { publicKeyOf, randomLocks, randomScalar } from "../src/tally.mjs";

export const bytes = (n, size = 32) => new Uint8Array(size).fill(n);

/** Signs like a wallet does, with Emurgo's CIP-8 library rather than code of our own. */
export function walletSign(secretKey, addressBytes, text, { lace = false } = {}) {
  const headers = MS.HeaderMap.new();
  headers.set_algorithm_id(MS.Label.from_algorithm_id(MS.AlgorithmId.EdDSA));
  // Lace does this too: createSigStructureHeaders in @cardano-sdk/key-management.
  if (lace) headers.set_key_id(addressBytes);
  headers.set_header(MS.Label.new_text("address"), MS.CBORValue.new_bytes(addressBytes));
  const builder = MS.COSESign1Builder.new(MS.Headers.new(MS.ProtectedHeaderMap.new(headers), MS.HeaderMap.new()), new TextEncoder().encode(text), false);
  const signed = builder.build(ed25519.sign(builder.make_data_to_sign().to_bytes(), secretKey));
  const key = MS.COSEKey.new(MS.Label.from_key_type(MS.KeyType.OKP));
  key.set_algorithm_id(MS.Label.from_algorithm_id(MS.AlgorithmId.EdDSA));
  key.set_header(MS.Label.new_int(MS.Int.new_negative(MS.BigNum.from_str("1"))), MS.CBORValue.new_int(MS.Int.new_i32(6)));
  key.set_header(MS.Label.new_int(MS.Int.new_negative(MS.BigNum.from_str("2"))), MS.CBORValue.new_bytes(ed25519.getPublicKey(secretKey)));
  return { signature: bytesToHex(signed.to_bytes()), key: bytesToHex(key.to_bytes()) };
}

export function person(n, ada) {
  const secretKey = bytes(n);
  const hash = keyHash(ed25519.getPublicKey(secretKey));
  return { secretKey, hash, tag: TESTNET, ada, ticket: { secret: bytes(n + 100), ada } };
}

export async function start(people, { tag = TESTNET, minutes = 60 } = {}) {
  const snapshot = buildSnapshot(people);
  const keepers = [randomScalar(), randomScalar(), randomScalar()];
  const ends = BigInt(Math.floor(Date.now() / 1000) + minutes * 60);
  const poll = await openSimulator(bytes(7), snapshot.root, BigInt(tag), ends, keepers.map(publicKeyOf));
  const answerFor = (who, ticket = ticketFor(who.ticket.secret), ballot = poll.address, lace = who.lace) => {
    const text = signInText(ballot, ticket);
    return readWalletAnswer(walletSign(who.secretKey, Uint8Array.of(who.tag, ...who.hash), text, { lace }), who, text);
  };
  const self = {
    poll, snapshot, keepers, answerFor,
    ready: async () => { for (const [slot, keeperSecret] of keepers.entries()) await poll.call("keeperReady", { keeperSecret }, BigInt(slot)); },
    prove: (who) => poll.call("proveKey", {}, answerFor(who).key, who.hash),
    signIn: (who, over = {}) => poll.call(answerFor(who).circuit, { signature: answerFor(who).signature, snapshotPath: snapshot.path(people.indexOf(who)), ...over.state }, over.hash ?? who.hash, over.ada ?? who.ada, over.ticket ?? ticketFor(who.ticket.secret)),
    vote: (who, choice, state = {}) => poll.call("vote", { ticket: who.ticket, choice: CHOICES.indexOf(choice), locks: randomLocks(), ...state }),
    close: () => { poll.clock.now = Number(ends); },
    addAll: async () => { for (const [marker] of poll.ledger().ballots) await poll.call("addBallot", {}, marker); },
    open: (slot, keeperSecret = keepers[slot]) => poll.call("openTotal", { keeperSecret }, BigInt(slot)),
  };
  return self;
}
