// Runs the compiled contract in memory. Same rules as on the network, with no
// proofs, wallet or connection.
import { createCircuitContext, createConstructorContext, sampleContractAddress } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger } from "../managed/renters-pass/contract/index.js";
import { witnesses } from "./contract.mjs";

const nobody = "00".repeat(32);

export async function openSimulator(...args) {
  const contract = new Contract(witnesses);
  const address = sampleContractAddress();
  let { currentContractState: { data: state } } = await contract.initialState(createConstructorContext({}, nobody), ...args);
  const clock = { now: Math.floor(Date.now() / 1000) };
  let queue = Promise.resolve();
  return {
    /** Runs one circuit. A refused call changes nothing. */
    call(circuit, privateState, ...args) {
      const time = clock.now;
      const result = queue.then(async () => {
        const context = createCircuitContext({ circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: nobody, contractState: state, privateState, time });
        const answer = await contract.impureCircuits[circuit](context, ...args);
        state = answer.context.callContext.currentQueryContext.state;
        return answer.result;
      });
      queue = result.catch(() => {});
      return result;
    },
    address,
    clock,
    ledger: () => ledger(state),
    raw: () => state,
  };
}
