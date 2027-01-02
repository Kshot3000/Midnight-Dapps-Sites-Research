// Sends one step of a job to a Midnight test network. The amounts stay here: the
// proofs are made in this browser, and the Midnight wallet only adds the fee, and
// the money when the client locks it, and sends the finished transaction.
//
// When somebody else's step lands first, the network can turn this one away.
// This notices, makes a new proof and sends that.
import { createCircuitContext, createConstructorContext, decodeZswapLocalState } from "@midnight-ntwrk/compact-runtime";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { fromHex, readContract } from "./chain.mjs";
import { SAID_NO_CODES, WalletFailure, isStillBusy } from "./reasons.mjs";

const NOBODY = "00".repeat(32);
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60_000);
const sleep = (time) => new Promise((resolve) => setTimeout(resolve, time));

// What a call may use on the network. Somebody else's call can land between this
// one's proof and its turn. Then there is more to write and less to clear away than
// was worked out here, and a call that goes over its budget is dropped, fee and all.
const withRoom = (transcript) => transcript && { ...transcript, gas: {
  readTime: transcript.gas.readTime * 3n / 2n, computeTime: transcript.gas.computeTime * 3n / 2n, bytesWritten: transcript.gas.bytesWritten * 3n, bytesDeleted: 0n,
} };
// The network refuses a small transaction at once ("Custom error: 231") when the part it has to
// check before it can charge the fee may take over 15 ms, and the fee itself takes 2.7 ms or more.
// So a call that comes near that goes into the part after the fee. In picoseconds:
const QUICK_ENOUGH = 10_000_000_000n;

// A wallet can take a while longer than this page to see that its last transaction
// landed. 1AM refuses another one for about a minute, and every try makes the
// person approve again, so the first wait is that long. Gives nothing if the
// transaction can't land any more by then.
async function addFee(api, transaction, onStep, { holds = async () => true, patience = 180_000, pause = 15_000 } = {}) {
  let wait = 4 * pause;
  for (const until = Date.now() + patience; ;) {
    try { return await api.balanceUnsealedTransaction(transaction, { payFees: true }); } catch (error) {
      if (!isStillBusy(error) || Date.now() > until) throw new WalletFailure("fee", error);
      onStep("waiting");
      await sleep(wait);
      wait = pause;
      if (!await holds()) return undefined;
    }
  }
}

/** Where a coin that the contract holds sits in the network's tree of coins. The ledger only prints the tree, so this reads the print. */
function findCoin(held, address, { nonce, color, value }) {
  const { commitment } = ledger9.ZswapOutput.newContractOwned({ nonce: toHex(nonce), type: toHex(color), value }, 0, address);
  const [, index] = new RegExp(`(\\d+): \\(${commitment}`).exec(held.toString()) ?? [];
  if (index === undefined) throw new Error("The network doesn’t show the locked money yet. Try again in a minute.");
  return BigInt(index);
}

/**
 * The coins that a call moves. The contract's proof names each one by its hash,
 * and the network only accepts the call together with exactly those coins.
 */
function moveCoins({ inputs, outputs }, { address, held, payee, part }) {
  const offers = [
    ...inputs.map((coin) => ledger9.ZswapOffer.fromInput(ledger9.ZswapInput.newContractOwned(coin, 0, address, held))),
    ...outputs.map(({ coinInfo, recipient }) => ledger9.ZswapOffer.fromOutput(recipient.is_left
      // Sealed for the payee's wallet, so that it finds the coin by itself.
      ? ledger9.ZswapOutput.new(coinInfo, 0, payee.coinPublicKey, payee.encryptionPublicKey)
      : ledger9.ZswapOutput.newContractOwned(coinInfo, 0, address))),
  ];
  if (!offers.length) return undefined;
  const { claimedNullifiers, claimedShieldedReceives, claimedShieldedSpends } = part.effects;
  const offer = offers.reduce((all, one) => all.merge(one)), named = new Set([...claimedNullifiers, ...claimedShieldedReceives, ...claimedShieldedSpends]);
  if (![...offer.inputs.map(({ nullifier }) => nullifier), ...offer.outputs.map(({ commitment }) => commitment)].every((name) => named.has(name))) throw new Error("The coins and the contract’s proof don’t match.");
  return offer;
}

/**
 * Runs one circuit against the chain as it was read. Gives a transaction without its proofs, and a check whether it still holds later.
 * coin: the coin the contract pays from, if it does. payee: the public keys of the wallet that gets the money, if somebody does.
 */
export async function prepare(before, { network, contract, address, circuit, privateState, args, coin, payee, prover }) {
  const held = before.block.contractZswapState ? ledger9.ZswapChainState.deserialize(fromHex(before.block.contractZswapState)) : new ledger9.ZswapChainState();
  if (coin) privateState = { ...privateState, coinIndex: findCoin(held, address, coin) };
  if (payee) privateState = { ...privateState, payTo: { bytes: fromHex(payee.coinPublicKey) } };
  const context = createCircuitContext({
    circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: before.state, privateState,
    time: Math.max(Math.floor(Date.now() / 1000), Math.floor(before.block.timestamp / 1000)),
  });
  const { context: { callContext, callProofDataTrace: [trace] } } = await contract.impureCircuits[circuit](context, ...args);
  const { block, effects } = trace.initialQueryContext;
  const at = (state) => Object.assign(new ledger9.QueryContext(new ledger9.ChargedState(state), address), { block, effects });

  const query = at(ledger9.StateValue.decode(trace.initialQueryContext.state.state.encode()));
  const parameters = ledger9.LedgerParameters.deserialize(fromHex(before.block.ledgerParameters));
  const [parts] = ledger9.partitionTranscripts([new ledger9.PreTranscript(query, trace.publicTranscript)], parameters).map((each) => each.map(withRoom));
  const operation = ledger9.ContractState.deserialize(before.bytes).operation(circuit);
  const { verifierKey } = await prover.lookupKey(circuit);
  if (!operation?.verifierKey || !same(operation.verifierKey, verifierKey)) throw new Error("This page and the contract on the network don’t match. Reload the page.");

  const coins = moveCoins(decodeZswapLocalState(callContext.currentZswapLocalState), { address, held, payee, part: parts[0] });
  const build = ([guaranteed, fallible]) => ledger9.Transaction.fromPartsRandomized(network, coins, undefined, ledger9.Intent.new(inMinutes(30)).addCall(new ledger9.ContractCallPrototype(
    address, circuit, operation, guaranteed, fallible, trace.privateTranscriptOutputs, trace.input, trace.output, ledger9.communicationCommitmentRandomness(), circuit)));
  if (!coins && !parts[1] && build(parts).cost(parameters).computeTime > QUICK_ENOUGH) parts.reverse();
  return {
    unproven: build(parts),
    // The ledger's own check: does the contract still answer everything the way the proof says it did?
    holds(now) {
      let current = at(ledger9.ContractState.deserialize(now.bytes).data.state);
      try { for (const part of parts) if (part) current = current.runTranscript(part, ledger9.CostModel.initialCostModel()); return true; } catch { return false; }
    },
  };
}

/**
 * Does one step and waits until the network shows it.
 * landed(now): whether the chain, as readContract gives it, shows that this step happened. It may ask elsewhere too.
 * prover: { check, prove, lookupKey } from zkir-v3. onStep hears "proving", "sending", "waiting" while the wallet
 * is still busy, "submitting" and, when somebody else got in first, "again".
 * A step that the contract refuses throws here, before anything is sent.
 */
export async function call({ api, network, contract, address, circuit, privateState, args = [], coin, payee, landed, prover, onStep = () => {}, read = (at) => readContract(network, at), tries = 6, pause = 3000, patience = 180_000 }) {
  for (let left = tries; ; left--) {
    const before = await read(address);
    if (await landed(before)) return;
    onStep(left === tries ? "proving" : "again");
    const { unproven, holds } = await prepare(before, { network, contract, address, circuit, privateState, args, coin, payee, prover });
    // The ledger words a failed proof in its own way, so keep what the prover said.
    let stopped;
    const noting = (work) => async (...input) => { try { return await work(...input); } catch (error) { stopped = error; throw error; } };
    const proven = await unproven.prove({ lookupKey: noting(prover.lookupKey), check: noting(prover.check), prove: noting(prover.prove) }, ledger9.CostModel.initialCostModel())
      .catch((error) => { throw stopped ?? error; });
    // Nobody has to approve a transaction that can't land any more.
    const stillHolds = async () => left <= 1 || holds(await read(address));
    if (!await stillHolds()) continue;

    onStep("sending");
    const paid = await addFee(api, toHex(proven.serialize()), onStep, { holds: stillHolds });
    if (!paid) continue;
    onStep("submitting");
    let unsure;
    try { await api.submitTransaction(paid.tx); } catch (error) {
      unsure = new WalletFailure("send", error);
      if (SAID_NO_CODES.includes(unsure.code)) throw unsure;
    }
    // A wallet that couldn't confirm it may still have sent it, or lost the race. The chain knows.
    let lost = false;
    for (const until = Date.now() + (unsure ? patience / 4 : patience); Date.now() < until && !lost;) {
      let now;
      try { now = await read(address); } catch { /* Ask again. */ }
      if (now && await landed(now)) return;
      lost = Boolean(now) && !holds(now);
      if (!lost) await sleep(pause);
    }
    if (!lost || left <= 1) throw unsure ?? new Error(lost ? "The others kept getting in first, so this didn’t go through. Try again in a minute." : "The network hasn’t shown this yet. Look again in a few minutes before you send it another time.");
  }
}

/** What goes on the network for a new contract: its first record and its public verifier keys. */
const begin = async (contract, args) => (await contract.initialState(createConstructorContext({}, NOBODY), ...args)).currentContractState;
async function withKeys(state, prover) {
  for (const circuit of state.operations()) {
    const operation = state.operation(circuit);
    operation.verifierKey = await prover.verifierKey(circuit);
    state.setOperation(circuit, operation);
  }
  return state.serialize();
}

/**
 * Puts a new contract on the network. That needs no proof, only the public
 * verifier keys. Nobody can change the contract afterwards: it has no keyholders.
 * onAddress hears the address before the wallet is asked, so nothing gets lost.
 */
export async function deploy({ api, network, contract, args, prover, onAddress, onStep = () => {} }) {
  const made = new ledger9.ContractDeploy(ledger9.ContractState.deserialize(await withKeys(await begin(contract, args), prover)));
  onAddress(made.address);
  const unproven = ledger9.Transaction.fromPartsRandomized(network, undefined, undefined, ledger9.Intent.new(inMinutes(30)).addDeploy(made));
  const nothing = async () => { throw new Error("A new contract has nothing to prove."); };
  const proven = await unproven.prove({ lookupKey: nothing, check: nothing, prove: nothing }, ledger9.CostModel.initialCostModel());
  onStep("sending");
  const { tx } = await addFee(api, toHex(proven.serialize()), onStep);
  onStep("submitting");
  try { await api.submitTransaction(tx); } catch (error) { throw new WalletFailure("send", error); }
  return made.address;
}

/**
 * Before somebody starts work for a job they were sent: is it really this contract,
 * can nobody change it, is the money in it, and has nothing been set up in advance?
 * Whoever deploys a contract also writes its first record, so the record alone proves nothing.
 */
export async function inspect({ bytes, block, ledger }, { contract, address, coin, color, prover }) {
  const state = ledger9.ContractState.deserialize(bytes), circuits = Object.keys(contract.provableCircuits ?? contract.impureCircuits).sort();
  const wrong = new Error("This isn’t an untouched escrow from this page. Don’t start work for it, and ask for a new link.");
  // With no keyholders and none asked for, the ledger takes changes from anyone.
  if (state.maintenanceAuthority.committee.length || state.maintenanceAuthority.threshold < 1 || state.operations().map(String).sort().join() !== circuits.join()) throw wrong;
  for (const circuit of circuits) {
    // The whole slot is compared, because it can hold keys for other proof versions too.
    const expected = new ledger9.ContractOperation();
    expected.verifierKey = await prover.verifierKey(circuit);
    if (!same(state.operation(circuit).serialize(), expected.serialize())) throw wrong;
  }
  const { phase, freelancerDigest, splitFrom, clientCollected, freelancerCollected } = ledger;
  if (phase !== 1n || freelancerDigest || splitFrom === 2n || clientCollected || freelancerCollected || !same(ledger.token, color)) throw wrong;
  findCoin(ledger9.ZswapChainState.deserialize(fromHex(block.contractZswapState)), address, coin);
}

/**
 * Whoever puts a contract on the network also writes its first record, and can write things there
 * that its rules would never allow. So this page writes that record again, the way it would have
 * itself, and compares every byte. From there on, only the rules can have changed it.
 * first: as readFirst gives it. args(ledger): what the contract was started with, read back from its record.
 */
export async function checkStart(first, { contract, prover, args }) {
  const wrong = new Error("This isn’t an untouched escrow from this page. Don’t start work for it, and ask for a new link.");
  // The record can hold things that no contract can be started with.
  const state = await Promise.resolve().then(() => begin(contract, args(first.ledger))).catch(() => { throw wrong; });
  if (!same(await withKeys(state, prover), first.bytes)) throw wrong;
}
