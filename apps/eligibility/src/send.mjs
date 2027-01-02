// Sends one answer to a Midnight test network. The age stays here: the proof is
// made in this browser, and the Midnight wallet only adds the fee and sends the
// finished transaction.
import { createCircuitContext } from "@midnight-ntwrk/compact-runtime";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { Contract } from "../managed/eligibility/contract/index.js";
import { fromHex, readContract } from "./chain.mjs";
import { WalletFailure, isStillBusy } from "./reasons.mjs";

const NOBODY = "00".repeat(32);
const contract = new Contract({
  issuerSecret: () => { throw new Error("Only the issuer can do that."); },
  holderSecret: ({ privateState }) => [privateState, privateState.secret],
  holderAttribute: ({ privateState }) => [privateState, BigInt(privateState.age)],
  holderPath: ({ privateState, ledger }, leaf) => {
    const path = ledger.activeCredentials.findPathForLeaf(leaf);
    if (!path) throw new Error("This card isn’t in the contract.");
    return [privateState, path];
  },
});

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60_000);

// What a call may use on the network. Somebody else's call can land between this
// one's proof and its turn. Then there is more to write and less to clear away than
// was worked out here, and a call that goes over its budget is dropped, fee and all.
// The ledger keeps a small map in one piece, so the second entry writes the first one again.
const SMALL_MAP = 4000n;
const withRoom = (transcript) => transcript && { ...transcript, gas: {
  readTime: transcript.gas.readTime * 3n / 2n, computeTime: transcript.gas.computeTime * 3n / 2n, bytesWritten: transcript.gas.bytesWritten * 3n + SMALL_MAP, bytesDeleted: 0n,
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

/**
 * Runs one circuit against the chain's current state, proves it and sends it.
 * prover: { check, prove, lookupKey } from zkir-v3. onStep hears "proving", "sending", "waiting" while the
 * wallet is still busy and, just before it goes to the network, "submitting".
 * A call that the contract refuses throws here, before anything is sent.
 */
export async function call({ api, network, address, circuit, privateState, args = [], prover, onStep = () => {} }) {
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
  const unproven = ledger9.Transaction.fromPartsRandomized(network, undefined, undefined, ledger9.Intent.new(inMinutes(30)).addCall(prototype));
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
