// Sends one step of a group to the Preview testnet. The pay stays here: the
// proof is made in this browser, and the Midnight wallet only adds the fee and
// sends the finished transaction.
//
// Each step changes the group everybody shares, so a proof holds only for the
// group as it was. When a coworker gets in first, the network turns the other one
// away. This notices, makes a new proof and sends that.
import { createCircuitContext } from "@midnight-ntwrk/compact-runtime";
import * as ledger9 from "@midnightntwrk/ledger-v9";
import { Contract } from "../managed/underpaid/contract/index.js";
import { readChain } from "./chain.mjs";
import { witnesses } from "./contract.mjs";
import { fromHex, toHex } from "./hex.mjs";
import { SAID_NO_CODES, WalletFailure, isStillBusy } from "./reasons.mjs";

const contract = new Contract(witnesses);
const NOBODY = "00".repeat(32);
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

// A wallet can take a while longer than this page to see that its last transaction
// landed. 1AM refuses another one for about a minute, and every try makes the
// person approve again, so the first wait is that long. Gives nothing if the
// transaction can't land any more by then.
export async function addFee(api, transaction, onStep, { holds = async () => true, patience = 180_000, pause = 15_000 } = {}) {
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

/** Runs one circuit against the chain as it was read. Gives a transaction without its proof, and a check whether it still holds later. */
async function prepare(before, { network, address, circuit, privateState, args, prover }) {
  const context = createCircuitContext({
    circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: before.state, privateState,
    time: Math.max(Math.floor(Date.now() / 1000), Math.floor(before.block.timestamp / 1000)),
  });
  const { context: { callProofDataTrace: [trace] } } = await contract.impureCircuits[circuit](context, ...args);
  const { block, effects } = trace.initialQueryContext;
  const at = (state) => Object.assign(new ledger9.QueryContext(new ledger9.ChargedState(state), address), { block, effects });

  const query = at(ledger9.StateValue.decode(trace.initialQueryContext.state.state.encode()));
  const parameters = ledger9.LedgerParameters.deserialize(fromHex(before.block.ledgerParameters));
  const [parts] = ledger9.partitionTranscripts([new ledger9.PreTranscript(query, trace.publicTranscript)], parameters);
  const [guaranteed, fallible] = parts.map(withRoom);
  const operation = ledger9.ContractState.deserialize(before.bytes).operation(circuit);
  const { verifierKey } = await prover.lookupKey(circuit);
  if (!operation?.verifierKey || !same(operation.verifierKey, verifierKey)) throw new Error("This page and the contract on the network don’t match. Reload the page.");

  const prototype = new ledger9.ContractCallPrototype(address, circuit, operation, guaranteed, fallible, trace.privateTranscriptOutputs, trace.input, trace.output, ledger9.communicationCommitmentRandomness(), circuit);
  return {
    unproven: ledger9.Transaction.fromPartsRandomized(network, undefined, undefined, ledger9.Intent.new(inMinutes(30)).addCall(prototype)),
    // The ledger's own check: does the contract still answer everything the way the proof says it did?
    holds(now) {
      let current = at(ledger9.ContractState.deserialize(now.bytes).data.state);
      try { for (const part of [guaranteed, fallible]) if (part) current = current.runTranscript(part, ledger9.CostModel.initialCostModel()); return true; } catch { return false; }
    },
  };
}

/**
 * Does one step and waits until the network shows it.
 * landed(ledger): whether the chain shows that this step happened.
 * prover: { check, prove, lookupKey } from zkir-v3. onStep hears "proving", "sending", "waiting" while the wallet
 * is still busy, "submitting" and, when somebody else got in first, "again".
 * A step that the contract refuses throws here, before anything is sent.
 */
export async function call({ api, network, address, circuit, privateState, args = [], landed, prover, onStep = () => {}, read = readChain, tries = 6, pause = 3000, patience = 180_000 }) {
  for (let left = tries; ; left--) {
    const before = await read(address);
    if (landed(before.ledger)) return;
    onStep(left === tries ? "proving" : "again");
    const { unproven, holds } = await prepare(before, { network, address, circuit, privateState, args, prover });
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
      if (now && landed(now.ledger)) return;
      lost = Boolean(now) && !holds(now);
      if (!lost) await sleep(pause);
    }
    if (!lost || left <= 1) throw unsure ?? new Error(lost ? "The others kept getting in first, so this didn’t go through. Try again in a minute." : "The network hasn’t shown this yet. Look again in a few minutes before you send it another time.");
  }
}
