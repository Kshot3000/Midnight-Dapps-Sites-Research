// A contract that exists only in memory, run by Midnight's own ledger code.
// The practice mode and the tests both use it.
import {
  ContractDeploy, ContractMaintenanceAuthority, ContractOperation, ContractState, CostModel, Intent, LedgerState, Transaction,
  TransactionContext, WellFormedStrictness,
} from "@midnightntwrk/ledger-v9";

export const PRACTICE = "practice";

export class PracticeChain {
  #ledger;
  address = null;

  constructor(network) { this.#ledger = LedgerState.blank(network); }

  static async create({ keys, committee, threshold, network = PRACTICE }) {
    const state = new ContractState();
    for (const [name, key] of Object.entries(keys)) {
      const operation = new ContractOperation();
      operation.verifierKey = key;
      state.setOperation(name, operation);
    }
    state.maintenanceAuthority = new ContractMaintenanceAuthority(committee, threshold, 0n);
    const chain = new PracticeChain(network);
    const deploy = new ContractDeploy(state);
    const intent = Intent.new(new Date(Date.now() + 600_000)).addDeploy(deploy);
    const refuse = async () => { throw new Error("Nothing to prove."); };
    const transaction = Transaction.fromParts(network, undefined, undefined, intent);
    chain.apply(await transaction.prove({ lookupKey: async () => undefined, check: refuse, prove: refuse }, CostModel.initialCostModel()));
    chain.address = deploy.address;
    return chain;
  }

  /** Throws with the ledger's own reason when it refuses. Fees are left out, everything else is checked. */
  apply(transaction) {
    const now = new Date();
    const rules = new WellFormedStrictness();
    rules.enforceBalancing = false;
    const seconds = BigInt(Math.floor(now / 1000));
    const block = { secondsSinceEpoch: seconds, secondsSinceEpochErr: 0, parentBlockHash: "00".repeat(32), lastBlockTime: seconds };
    const checked = transaction.bind().wellFormed(this.#ledger, rules, now);
    const [next, result] = this.#ledger.apply(checked, new TransactionContext(this.#ledger, block));
    if (result.type !== "success") throw new Error(result.error ?? "The ledger refused the change.");
    this.#ledger = next;
  }

  state() {
    return this.#ledger.index(this.address).serialize();
  }
}
