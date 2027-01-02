// Sends payments and answers to a Midnight test network. The amounts and names stay
// here: the proofs are made in this browser, and the Midnight wallet only adds the
// fee, and the money for a payment, and sends the finished transaction.
//
// One transaction can hold several calls, so one approval pays several people.
// When somebody else's call lands first, the network can turn this one away. This
// notices, makes new proofs and sends those.
import { ContractState, createCircuitContext, createConstructorContext, decodeZswapLocalState } from "@midnight-ntwrk/compact-runtime";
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
// The ledger keeps a small map in one piece, so the second entry writes the first one again.
const SMALL_MAP = 4000n;
const withRoom = (transcript) => transcript && { ...transcript, gas: {
  readTime: transcript.gas.readTime * 3n / 2n, computeTime: transcript.gas.computeTime * 3n / 2n, bytesWritten: transcript.gas.bytesWritten * 3n + SMALL_MAP, bytesDeleted: 0n,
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

/**
 * The coins that the calls make, each sealed for the wallet it goes to, so that the
 * wallet finds it by itself. The contract's proof names each coin by its hash, and the
 * network only accepts the calls together with exactly those coins.
 */
function makeCoins(outputs, payees, parts) {
  if (!outputs.length) return undefined;
  const made = outputs.map(({ coinInfo, recipient }) => {
    const owner = recipient.left, payee = payees.find(({ coinPublicKey }) => coinPublicKey === owner);
    return ledger9.ZswapOutput.new(coinInfo, 0, owner, payee.encryptionPublicKey);
  });
  const named = new Set(parts.flatMap(({ effects }) => effects.claimedShieldedSpends));
  if (!made.every(({ commitment }) => named.has(commitment))) throw new Error("The coins and the contract’s proof don’t match.");
  return made.map((output) => ledger9.ZswapOffer.fromOutput(output)).reduce((all, one) => all.merge(one));
}

/**
 * Runs the calls, one after the other, against the chain as it was read. Gives a
 * transaction without its proofs, and a check whether it still holds later.
 * calls: [{ circuit, privateState, args }]. payees: the public keys of the wallets that get money.
 */
export async function prepare(before, { network, contract, address, calls, payees = [], prover }) {
  const at = (state, { block, effects }) => Object.assign(new ledger9.QueryContext(new ledger9.ChargedState(state), address), { block, effects });
  const time = Math.max(Math.floor(Date.now() / 1000), Math.floor(before.block.timestamp / 1000)), state = ContractState.deserialize(before.bytes);
  const runs = [], outputs = [];
  for (const { circuit, privateState, args = [] } of calls) {
    const context = createCircuitContext({ circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: state, privateState, time });
    const { context: { callContext, callProofDataTrace: [trace] } } = await contract.impureCircuits[circuit](context, ...args);
    runs.push({ circuit, trace, query: at(ledger9.StateValue.decode(trace.initialQueryContext.state.state.encode()), trace.initialQueryContext) });
    outputs.push(...decodeZswapLocalState(callContext.currentZswapLocalState).outputs);
    state.data = callContext.currentQueryContext.state; // The next call starts where this one ends.
  }
  const parameters = ledger9.LedgerParameters.deserialize(fromHex(before.block.ledgerParameters));
  const parts = ledger9.partitionTranscripts(runs.map(({ query, trace }) => new ledger9.PreTranscript(query, trace.publicTranscript)), parameters).map((pair) => pair.map(withRoom));
  const onChain = ledger9.ContractState.deserialize(before.bytes);
  for (const { circuit } of runs) {
    const { verifierKey } = await prover.lookupKey(circuit);
    if (!onChain.operation(circuit)?.verifierKey || !same(onChain.operation(circuit).verifierKey, verifierKey)) throw new Error("This page and the contract on the network don’t match. Reload the page.");
  }
  const coins = makeCoins(outputs, payees, parts.map(([guaranteed, fallible]) => guaranteed ?? fallible));
  const build = () => ledger9.Transaction.fromPartsRandomized(network, coins, undefined, runs.reduce((intent, { circuit, trace }, i) => intent.addCall(new ledger9.ContractCallPrototype(
    address, circuit, onChain.operation(circuit), ...parts[i], trace.privateTranscriptOutputs, trace.input, trace.output, ledger9.communicationCommitmentRandomness(), circuit)), ledger9.Intent.new(inMinutes(30))));
  if (!coins && parts.every(([, fallible]) => !fallible) && build().cost(parameters).computeTime > QUICK_ENOUGH) for (const pair of parts) pair.reverse();
  return {
    unproven: build(),
    // The ledger's own check: does the contract still answer everything the way the proofs say it did?
    holds(now) {
      let current = ledger9.ContractState.deserialize(now.bytes).data.state;
      try {
        runs.forEach(({ trace }, i) => { for (const part of parts[i]) if (part) current = at(current, trace.initialQueryContext).runTranscript(part, ledger9.CostModel.initialCostModel()).state.state; });
        return true;
      } catch { return false; }
    },
  };
}

/**
 * Makes the calls in one transaction and waits until the network shows it.
 * landed(now): whether the chain, as readContract gives it, shows that they happened. It may ask elsewhere too.
 * prover: { check, prove, lookupKey } from zkir-v3. onStep hears "proving", "sending", "waiting" while the wallet
 * is still busy, "submitting" and, when somebody else got in first, "again".
 * A call that the contract refuses throws here, before anything is sent.
 * calls: a list, or a function that makes it from the chain as it stands.
 */
export async function call({ api, network, contract, address, calls, payees, landed, prover, onStep = () => {}, read = (at) => readContract(network, at), tries = 6, pause = 3000, patience = 180_000 }) {
  for (let left = tries; ; left--) {
    const before = await read(address);
    if (await landed(before)) return;
    onStep(left === tries ? "proving" : "again");
    const { unproven, holds } = await prepare(before, { network, contract, address, calls: typeof calls === "function" ? await calls(before) : calls, payees, prover });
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

/** Is this really a circle of this page's contract, and can nobody change it? Anyone could put another contract at the end of a link. */
export async function inspect({ bytes }, { contract, prover }) {
  const state = ledger9.ContractState.deserialize(bytes), circuits = Object.keys(contract.provableCircuits ?? contract.impureCircuits).sort();
  const wrong = new Error("This isn’t a circle from this page, so don’t pay into it. Ask for a new link.");
  // With no keyholders and none asked for, the ledger takes changes from anyone.
  if (state.maintenanceAuthority.committee.length || state.maintenanceAuthority.threshold < 1 || state.operations().map(String).sort().join() !== circuits.join()) throw wrong;
  for (const circuit of circuits) {
    // The whole slot is compared, because it can hold keys for other proof versions too.
    const expected = new ledger9.ContractOperation();
    expected.verifierKey = await prover.verifierKey(circuit);
    if (!same(state.operation(circuit).serialize(), expected.serialize())) throw wrong;
  }
}

/**
 * Whoever puts a contract on the network also writes its first record, and can write things there
 * that its rules would never allow. So this page writes that record again, the way it would have
 * itself, and compares every byte. From there on, only the rules can have changed it.
 * first: as readFirst gives it. args(ledger): what the contract was started with, read back from its record.
 */
export async function checkStart(first, { contract, prover, args }) {
  const wrong = new Error("This isn’t a circle from this page, so don’t pay into it. Ask for a new link.");
  // The record can hold things that no contract can be started with.
  const state = await Promise.resolve().then(() => begin(contract, args(first.ledger))).catch(() => { throw wrong; });
  if (!same(await withKeys(state, prover), first.bytes)) throw wrong;
}
