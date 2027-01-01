// Sends one step of an auction to a Midnight test network. The bid stays here: the proof is
// made in this browser, and the Midnight wallet only adds the fee and sends the
// finished transaction.
import { createCircuitContext, createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { fromHex, readContract } from "./chain.mjs";
import { WalletFailure, isStillBusy } from "./reasons.mjs";
import { contract } from "./simulator.mjs";

const NOBODY = "00".repeat(32);
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60_000);

// What a call may use on the network. Somebody else's call can land between this
// one's proof and its turn. Then there is more to write and less to clear away than
// was worked out here, and a call that goes over its budget is dropped, fee and all.
const withRoom = (transcript) => transcript && { ...transcript, gas: {
  readTime: transcript.gas.readTime * 3n / 2n, computeTime: transcript.gas.computeTime * 3n / 2n, bytesWritten: transcript.gas.bytesWritten * 3n, bytesDeleted: 0n,
} };

// A wallet can take a while longer than this page to see that its last transaction
// landed. 1AM refuses another one for about a minute, and every try makes the
// person approve again, so the first wait is that long.
async function addFee(api, transaction, onStep, { patience = 180_000, pause = 15_000 } = {}) {
  let wait = 4 * pause;
  for (const until = Date.now() + patience; ;) {
    try { return await api.balanceUnsealedTransaction(transaction, { payFees: true }); } catch (error) {
      if (!isStillBusy(error) || Date.now() > until) throw new WalletFailure("fee", error);
      onStep("waiting");
      await new Promise((resolve) => setTimeout(resolve, wait));
      wait = pause;
    }
  }
}

/** Runs one circuit against the chain's current state, and makes a transaction of it that still needs its proof. */
export async function prepare({ network, address, circuit, privateState, args = [], prover }) {
  const before = await readContract(network, address);
  const context = createCircuitContext({
    circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: before.state, privateState,
    time: Math.max(Math.floor(Date.now() / 1000), Math.floor(before.block.timestamp / 1000)),
  });
  const { context: { callProofDataTrace: [trace] } } = await contract.impureCircuits[circuit](context, ...args);

  const query = new ledger9.QueryContext(new ledger9.ChargedState(ledger9.StateValue.decode(trace.initialQueryContext.state.state.encode())), address);
  query.block = trace.initialQueryContext.block;
  query.effects = trace.initialQueryContext.effects;
  const parameters = ledger9.LedgerParameters.deserialize(fromHex(before.block.ledgerParameters));
  const [[guaranteed, fallible]] = ledger9.partitionTranscripts([new ledger9.PreTranscript(query, trace.publicTranscript)], parameters);
  const operation = ledger9.ContractState.deserialize(before.bytes).operation(circuit);
  const { verifierKey } = await prover.lookupKey(circuit);
  if (!operation?.verifierKey || !same(operation.verifierKey, verifierKey)) throw new Error("This page and the contract on the network don’t match. Reload the page.");

  const prototype = new ledger9.ContractCallPrototype(address, circuit, operation, withRoom(guaranteed), withRoom(fallible), trace.privateTranscriptOutputs, trace.input, trace.output, ledger9.communicationCommitmentRandomness(), circuit);
  return ledger9.Transaction.fromPartsRandomized(network, undefined, undefined, ledger9.Intent.new(inMinutes(30)).addCall(prototype));
}

/**
 * Runs one circuit against the chain's current state, proves it and sends it.
 * prover: { check, prove, lookupKey } from zkir-v3. onStep hears "proving", "sending", "waiting" while the
 * wallet is still busy and, just before it goes to the network, "submitting".
 * A call that the contract refuses throws here, before anything is sent.
 */
export async function call({ api, network, address, circuit, privateState, args = [], prover, onStep = () => {} }) {
  const unproven = await prepare({ network, address, circuit, privateState, args, prover });
  onStep("proving");
  // The ledger words a failed proof in its own way, so keep what the prover said.
  let stopped;
  const noting = (work) => async (...input) => { try { return await work(...input); } catch (error) { stopped = error; throw error; } };
  const proven = await unproven.prove({ lookupKey: noting(prover.lookupKey), check: noting(prover.check), prove: noting(prover.prove) }, ledger9.CostModel.initialCostModel())
    .catch((error) => { throw stopped ?? error; });
  onStep("sending");
  const { tx } = await addFee(api, toHex(proven.serialize()), onStep);
  onStep("submitting");
  try { await api.submitTransaction(tx); } catch (error) { throw new WalletFailure("send", error); }
}

/**
 * Puts a new contract on the network. That needs no proof, only the public
 * verifier keys. Nobody can change the contract afterwards: it has no keyholders.
 * onAddress hears the address before the wallet is asked, so nothing gets lost.
 */
export async function deploy({ api, network, args, prover, onAddress, onStep = () => {} }) {
  const { currentContractState: state } = await contract.initialState(createConstructorContext({}, NOBODY), ...args);
  for (const circuit of state.operations()) {
    const operation = state.operation(circuit);
    operation.verifierKey = await prover.verifierKey(circuit);
    state.setOperation(circuit, operation);
  }
  const made = new ledger9.ContractDeploy(ledger9.ContractState.deserialize(state.serialize()));
  onAddress(made.address);
  const unproven = ledger9.Transaction.fromPartsRandomized(network, undefined, undefined, ledger9.Intent.new(inMinutes(30)).addDeploy(made));
  const nothing = async () => { throw new Error("A new auction has nothing to prove."); };
  const proven = await unproven.prove({ lookupKey: nothing, check: nothing, prove: nothing }, ledger9.CostModel.initialCostModel());
  onStep("sending");
  const { tx } = await addFee(api, toHex(proven.serialize()), onStep);
  onStep("submitting");
  try { await api.submitTransaction(tx); } catch (error) { throw new WalletFailure("send", error); }
  return made.address;
}
