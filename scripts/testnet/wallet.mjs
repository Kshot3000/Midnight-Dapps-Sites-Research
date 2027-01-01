// A wallet on the Preview testnet, and contracts deployed and called with real proofs.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deployContract, findDeployedContract } from "@midnight-ntwrk/midnight-js-contracts";
import { httpClientProofProvider } from "@midnight-ntwrk/midnight-js-http-client-proof-provider";
import { indexerPublicDataProvider } from "@midnight-ntwrk/midnight-js-indexer-public-data-provider";
import { levelPrivateStateProvider } from "@midnight-ntwrk/midnight-js-level-private-state-provider";
import { NodeZkConfigProvider } from "@midnight-ntwrk/midnight-js-node-zk-config-provider";
import { CompiledContract } from "@midnight-ntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime";
import { FluentWalletBuilder, MidnightWalletProvider, logger as testkitLogger } from "@midnight-ntwrk/testkit-js";
import { HttpsProxyAgent } from "https-proxy-agent";
import pino from "pino";
import WebSocket from "ws";

testkitLogger.level = "warn";
const environment = {
  walletNetworkId: "preview",
  networkId: "preview",
  indexer: "https://indexer.preview.midnight.network/api/v4/graphql",
  indexerWS: "wss://indexer.preview.midnight.network/api/v4/graphql/ws",
  node: "https://rpc.preview.midnight.network",
  nodeWS: "wss://rpc.preview.midnight.network",
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? "http://127.0.0.1:6300",
  faucet: undefined,
};

// WebSockets ignore the proxy settings of the machine unless told. Without the
// indexer's compressed protocol, which unpacks every event on its own in
// JavaScript, a wallet syncs in minutes instead of hours.
const agent = process.env.HTTPS_PROXY && new HttpsProxyAgent(process.env.HTTPS_PROXY);
globalThis.WebSocket = class extends WebSocket {
  constructor(url, protocols, options) { super(url, [protocols].flat().filter((name) => !name?.endsWith("+deflate")), agent ? { ...options, agent } : options); }
};

export async function openWallet(seedFile) {
  const { seed } = JSON.parse(readFileSync(seedFile, "utf8"));
  if (!/^[0-9a-f]{64}$/i.test(seed ?? "")) throw new Error("The seed file does not hold 64 hexadecimal characters.");
  const version = await fetch(`${environment.proofServer}/version`).then((answer) => answer.text());
  if (version.trim() !== "9.0.2") throw new Error(`Needs proof server 9.0.2, found ${version}.`);

  const builder = FluentWalletBuilder.forEnvironment(environment).withSeed(seed);
  builder.config.skipLedgerV8DustHistory = true; // Empty since ledger 9.
  builder.config.batchUpdates = { size: 1000, timeout: 100, spacing: 0 }; // The default of 10 events takes hours.
  const { wallet, seeds, keystore } = await builder.buildWithoutStarting();
  const provider = await MidnightWalletProvider.withWallet(pino({ level: "warn" }), environment, wallet, seeds, keystore);
  await provider.start(false);
  console.log(`Syncing ${keystore.getBech32Address()} with Preview. This takes about 10 minutes.`);
  let last = 0;
  await new Promise((resolve, reject) => provider.wallet.state().subscribe({
    error: reject,
    next: ({ isSynced, dust }) => {
      if (Date.now() - last > 15_000) console.log(`${new Date().toISOString()} DUST events ${dust.progress?.appliedIndex} of ${dust.progress?.highestRelevantWalletIndex}`), last = Date.now();
      if (isSynced && !dust.availableCoins.length) reject(new Error("This wallet has no DUST for fees. It needs test NIGHT that is registered to make DUST."));
      if (isSynced && dust.availableCoins.length && dust.balance(new Date()) > 0n) resolve();
    },
  }));
  return provider;
}

/** DUST to spend now, in whole DUST. */
export const dustOf = (provider) => new Promise((resolve) => {
  const seen = provider.wallet.state().subscribe(({ dust }) => { resolve(Number(dust.balance(new Date())) / 1e15); setTimeout(() => seen.unsubscribe()); });
});

/**
 * One app's compiled contract, ready to deploy. Everybody in a scenario pays
 * with the same wallet and proves with their own secrets, given to `as`.
 */
export async function loadContract(provider, app, scenarioWitnesses) {
  const folder = fileURLToPath(new URL(`./managed/${app}`, import.meta.url));
  const module = await import(`./managed/${app}/contract/index.js`);
  const witnesses = typeof scenarioWitnesses === "function" ? scenarioWitnesses(module.pureCircuits) : scenarioWitnesses;
  const compiledContract = CompiledContract.make(app, module.Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(folder));
  const zkConfigProvider = new NodeZkConfigProvider(folder);
  const publicDataProvider = indexerPublicDataProvider(environment.indexer, environment.indexerWS);
  const providers = {
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName: `${app}-${Date.now()}`,
      privateStoragePasswordProvider: () => "Testnet-Runs-2027-local",
      accountId: provider.getCoinPublicKey(),
    }),
    publicDataProvider,
    zkConfigProvider,
    proofProvider: httpClientProofProvider(environment.proofServer, zkConfigProvider),
    walletProvider: provider,
    midnightProvider: provider,
    config: { networkId: environment.networkId, ttlSeconds: 3600 },
  };
  let people = 0;
  return {
    pure: module.pureCircuits,
    /** Every circuit that can be called. */
    circuits: Object.keys(new module.Contract(witnesses).provableCircuits),
    async deploy(args, privateState = {}) {
      const deployed = await deployContract(providers, { compiledContract, privateStateId: `${app}-${people += 1}`, initialPrivateState: privateState, args });
      const address = deployed.deployTxData.public.contractAddress;
      return {
        address,
        transaction: deployed.deployTxData.public,
        /** The contract's public data, read back from the public indexer. */
        async read() {
          const { contractState } = await publicDataProvider.queryContractState(address);
          return module.ledger(contractState.deserialize({ v9: ContractState }).data);
        },
        async as(secrets) {
          const { callTx } = await findDeployedContract(providers, { compiledContract, contractAddress: address, privateStateId: `${app}-${people += 1}`, initialPrivateState: secrets });
          return callTx;
        },
      };
    },
  };
}
