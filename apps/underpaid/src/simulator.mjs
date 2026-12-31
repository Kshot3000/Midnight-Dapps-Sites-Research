// Runs the compiled contract in memory. Same rules as on the network, with no
// proofs, wallet or connection.
import { ContractState, createCircuitContext, createConstructorContext, sampleContractAddress } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger } from "../managed/underpaid/contract/index.js";
import { witnesses } from "./contract.mjs";

const nobody = "00".repeat(32);

export async function openSimulator() {
  const contract = new Contract(witnesses);
  const address = sampleContractAddress();
  let { currentContractState: { data: state } } = await contract.initialState(createConstructorContext({}, nobody));
  let queue = Promise.resolve();
  return {
    /** Runs one circuit. A refused call changes nothing. */
    call(circuit, privateState, ...args) {
      const result = queue.then(async () => {
        const context = createCircuitContext({ circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: nobody, contractState: state, privateState });
        const answer = await contract.impureCircuits[circuit](context, ...args);
        state = answer.context.callContext.currentQueryContext.state;
        return answer;
      });
      queue = result.catch(() => {});
      return result;
    },
    ledger: () => ledger(state),
    /** The state as an indexer would serve it, for tests. */
    serialize() { const whole = new ContractState(); whole.data = state; return whole.serialize(); },
  };
}
