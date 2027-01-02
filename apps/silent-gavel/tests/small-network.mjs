// A Midnight network in one process. It runs the ledger's own code, so a
// transaction only lands if its proofs are right and the contract allows it.
// It asks for no fees, but money has to balance. Its clock can be moved ahead.
import * as ledger from "@midnightntwrk/ledger-v9";

const toHex = (bytes) => Buffer.from(bytes).toString("hex");

const realNow = Date.now.bind(Date);

export function smallNetwork(name = "preview") {
  let state = ledger.LedgerState.blank(name), ahead = 0;
  const landed = [], refused = [], firsts = new Map(), locals = new Map();
  const time = () => realNow() + ahead;

  return {
    time, landed, refused,
    advance: (milliseconds) => { ahead += milliseconds; },
    /** What the indexer says when a page asks it about a contract. */
    answer(address) {
      const contract = state.index(address);
      return { data: { block: { timestamp: time(), ledgerParameters: toHex(state.parameters.serialize()), contractZswapState: toHex(state.zswap.filter(address).serialize()) }, contract: contract && { state: toHex(contract.serialize()) }, contractAction: { deploy: { state: firsts.get(address) } } } };
    },
    /** A wallet for shielded coins. It adds what a transaction is short of, and keeps the change. */
    wallet(prover) {
      const secret = ledger.ZswapSecretKeys.fromSeed(crypto.getRandomValues(new Uint8Array(32)));
      const { coinPublicKey, encryptionPublicKey } = secret;
      const coins = (type) => [...locals.get(secret).coins].filter((coin) => coin.type === type);
      locals.set(secret, landed.reduce((local, { guaranteedOffer }) => guaranteedOffer ? local.apply(secret, guaranteedOffer) : local, new ledger.ZswapLocalState()));
      let before;
      const balance = async (hex) => {
        before = locals.get(secret);
        let transaction = ledger.Transaction.deserialize("signature", "proof", "pre-binding", Buffer.from(hex, "hex")), offer;
        const add = (more) => { offer = offer ? offer.merge(more) : more; };
        for (const [token, short] of transaction.imbalances(0)) {
          if (token.tag !== "shielded" || short >= 0n) continue;
          let found = 0n;
          for (const coin of coins(token.raw)) {
            if (found >= -short) break;
            const [next, input] = locals.get(secret).spend(secret, coin, 0);
            locals.set(secret, next);
            add(ledger.ZswapOffer.fromInput(input));
            found += coin.value;
          }
          if (found < -short) throw new Error("Insufficient funds");
          if (found > -short) add(ledger.ZswapOffer.fromOutput(ledger.ZswapOutput.new(ledger.createShieldedCoinInfo(token.raw, found + short), 0, coinPublicKey, encryptionPublicKey)));
        }
        if (offer) transaction = transaction.merge(await ledger.Transaction.fromParts(name, offer).prove(prover, ledger.CostModel.initialCostModel()));
        return { tx: Buffer.from(transaction.serialize()).toString("hex") };
      };
      return {
        keys: { coinPublicKey, encryptionPublicKey },
        holds: (type) => coins(type).reduce((sum, { value }) => sum + value, 0n),
        api: { balanceUnsealedTransaction: balance, submitTransaction: async (hex) => {
          try { land(ledger.Transaction.deserialize("signature", "proof", "pre-binding", Buffer.from(hex, "hex")).bind()); } catch (error) { locals.set(secret, before); throw error; } // Its coins are free again.
        } },
      };
    },
    submit: (hex) => land(ledger.Transaction.deserialize("signature", "proof", "pre-binding", Buffer.from(hex, "hex")).bind()),
    /** Puts a contract here that is already on a public network, at the same address. Takes the transaction that opened it, as the indexer keeps it. */
    adopt(hex) {
      const [made] = [...ledger.Transaction.deserialize("signature", "proof", "binding", Buffer.from(hex, "hex")).intents.values()].flatMap(({ actions }) => actions).filter((action) => action instanceof ledger.ContractDeploy);
      land(ledger.Transaction.fromParts(name, undefined, undefined, ledger.Intent.new(new Date(time() + 600_000)).addDeploy(made)).eraseProofs(), false);
      return made.address;
    },
    /** Takes a transaction without its proofs, for tests of everything else. */
    submitUnproven: (transaction) => land(transaction.eraseProofs(), false),
  };

  function land(transaction, proven = true) {
    const now = new Date(time()), seconds = BigInt(Math.floor(now / 1000));
    const strictness = Object.assign(new ledger.WellFormedStrictness(), { enforceBalancing: false, verifyContractProofs: proven, verifyNativeProofs: proven, verifySignatures: proven });
    const context = new ledger.TransactionContext(state, { secondsSinceEpoch: seconds, secondsSinceEpochErr: 30, parentBlockHash: "00".repeat(32), lastBlockTime: seconds - 6n });
    // The public network turns away a small transaction when what it checks before the fee could take over 15 ms. The fee itself takes 2.65 ms.
    for (const { actions } of transaction.guaranteedOffer ? [] : transaction.intents?.values() ?? []) for (const { guaranteedTranscript } of actions) if (guaranteedTranscript && transaction.cost(state.parameters).computeTime > 12_350_000_000n) throw new Error("This takes too long to check.");
    for (const [token, left] of transaction.imbalances(0)) if (proven && token.tag === "shielded" && left < 0n) throw new Error("This spends more than was put in.");
    const [next, result] = state.apply(transaction.wellFormed(state, strictness, now), context);
    if (result.type !== "success") { refused.push(String(result.error)); throw new Error("The network turned it down."); }
    state = next.postBlockUpdate(now);
    for (const { actions } of transaction.intents?.values() ?? []) for (const { address, initialState } of actions) if (initialState) firsts.set(address, toHex(initialState.serialize()));
    landed.push(transaction);
    for (const [secret, local] of locals) if (transaction.guaranteedOffer) locals.set(secret, local.apply(secret, transaction.guaranteedOffer));
  }
}

/** The same network, if all its contracts had held everything that is in them from the start, without anybody asking their rules. */
export const rigged = (network) => ({ ...network, answer(address) {
  const { data } = network.answer(address);
  return { data: { ...data, contractAction: { deploy: data.contract } } };
} });
