// Real groups on the Preview testnet. This page makes the proofs, and the
// person's own wallet pays the fee and sends. This file is loaded only when somebody connects one.
import { Buffer } from "buffer/";
import { findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { dappConnectorProofProvider, dappConnectorWalletProviders } from "@midnightntwrk/midnight-js-dapp-connector-proof-provider";
import { FetchZkConfigProvider } from "@midnightntwrk/midnight-js-fetch-zk-config-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { CostModel } from "@midnightntwrk/midnight-js-protocol/v9";
import { createMidnightProviders } from "@midnightntwrk/midnight-js-utils";
import { Contract } from "../managed/underpaid/contract/index.js";
import { witnesses } from "./contract.mjs";
import { patient } from "./patience.mjs";
import { openProver } from "./prover.mjs";

// Reading a wallet's address needs Node's Buffer, which browsers don't have.
globalThis.Buffer ??= Buffer;

export const NETWORK = "preview";

/** Holds one call's private inputs, in memory, for as long as the call runs. */
function privateStates() {
  const states = new Map(), keys = new Map();
  const scoped = (address) => ({
    contractAddress: address,
    set: async (id, state) => { states.set(`${address}:${id}`, state); },
    get: async (id) => states.get(`${address}:${id}`) ?? null,
    remove: async (id) => { states.delete(`${address}:${id}`); },
    clear: async () => states.clear(),
  });
  return {
    forContract: scoped,
    clearAll: async () => states.clear(),
    setSigningKey: async (address, key) => { keys.set(address, key); },
    getSigningKey: async (address) => keys.get(address) ?? null,
    removeSigningKey: async (address) => { keys.delete(address); },
    clearSigningKeys: async () => keys.clear(),
  };
}

export async function openWithWallet(api, { address, indexer, indexerWS, proofs, onAsk, onWait }) {
  const { wallet, run } = patient(api, { prover: openProver({ params: `${proofs}/params/` }), onAsk, onWait });
  const zkConfigProvider = new FetchZkConfigProvider(proofs, { fetchFunc: (...args) => fetch(...args) });
  const providers = createMidnightProviders({
    privateStateProvider: privateStates(),
    publicDataProvider: indexerPublicDataProvider(indexer, indexerWS),
    zkConfigProvider,
    proofProvider: await dappConnectorProofProvider(wallet, zkConfigProvider, CostModel.initialCostModel()),
    ...await dappConnectorWalletProviders(wallet),
    config: { networkId: NETWORK, ttlSeconds: 1800 },
  });
  const compiledContract = CompiledContract.make("Underpaid", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets("."));
  let calls = 0;
  return {
    /** Checks the contract's circuits against this page's, proves, pays and sends. */
    async call(circuit, privateState, ...args) {
      const privateStateId = `call-${calls += 1}`;
      const contract = await findDeployedContract(providers, { compiledContract, contractAddress: address, privateStateId, initialPrivateState: privateState });
      try { return await run(() => contract.callTx[circuit](...args)); } finally { await providers.privateStateProvider.forContract(address).remove(privateStateId); }
    },
  };
}
