// The network the live run uses: a private one with a pre-funded test wallet,
// or the public Preview testnet with a wallet of your own. See README.md.
import { readFileSync } from "node:fs";
import { DAppConnectorWalletAdapter, FluentWalletBuilder, MidnightWalletProvider, initializeMidnightProviders, waitForFunds } from "@midnightntwrk/testkit-js";
import { HttpsProxyAgent } from "https-proxy-agent";
import pino from "pino";
import WebSocket from "ws";

const PREVIEW = process.env.SIGNEDNOBODY_NETWORK === "preview";
const local = (scheme, port, path = "") => `${scheme}://127.0.0.1:${port}${path}`;
const host = (scheme, name, path = "") => `${scheme}://${name}.preview.midnight.network${path}`;

export const environment = {
  walletNetworkId: PREVIEW ? "preview" : "undeployed",
  networkId: PREVIEW ? "preview" : "undeployed",
  indexer: PREVIEW ? host("https", "indexer", "/api/v4/graphql") : local("http", 8088, "/api/v4/graphql"),
  indexerWS: PREVIEW ? host("wss", "indexer", "/api/v4/graphql/ws") : local("ws", 8088, "/api/v4/graphql/ws"),
  node: PREVIEW ? host("https", "rpc") : local("http", 9944),
  nodeWS: PREVIEW ? host("wss", "rpc") : local("ws", 9944),
  proofServer: local("http", 6300),
  faucet: undefined,
};

// WebSockets ignore the proxy settings of the machine unless told. Without the
// indexer's compressed protocol, which unpacks every event on its own in
// JavaScript, a wallet syncs in minutes instead of hours.
if (PREVIEW) {
  const agent = process.env.HTTPS_PROXY && new HttpsProxyAgent(process.env.HTTPS_PROXY);
  globalThis.WebSocket = class extends WebSocket {
    constructor(url, protocols, options) { super(url, [protocols].flat().filter((name) => !name?.endsWith("+deflate")), agent ? { ...options, agent } : options); }
  };
}

function seed() {
  // This seed holds test tokens on every development network. Worthless anywhere else.
  if (!PREVIEW) return "1".padStart(64, "0");
  const file = process.env.SIGNEDNOBODY_SEED_FILE;
  if (!file) throw new Error('Set SIGNEDNOBODY_SEED_FILE to a file outside this repository that holds {"seed": "<64 hex characters>"}.');
  const { seed: value } = JSON.parse(readFileSync(file, "utf8"));
  if (!/^[0-9a-f]{64}$/i.test(value ?? "")) throw new Error("The seed file does not hold 64 hexadecimal characters.");
  return value;
}

/** The wallet without waiting for funds, for showing its address. */
export async function buildWallet() {
  const builder = FluentWalletBuilder.forEnvironment(environment).withSeed(seed());
  // Skips DUST history from before ledger 9, which is empty now.
  if (PREVIEW) {
    builder.config.skipLedgerV8DustHistory = true;
    builder.config.batchUpdates = { size: 1000, timeout: 100, spacing: 0 }; // The default of 10 events at a time is slow.
  }
  const { wallet, seeds, keystore } = await builder.buildWithoutStarting();
  const provider = await MidnightWalletProvider.withWallet(pino({ level: "warn" }), environment, wallet, seeds, keystore);
  return { provider, address: String(keystore.getBech32Address()) };
}

export async function openWallet() {
  const { provider, address } = await buildWallet();
  await provider.start(!PREVIEW);
  if (PREVIEW) {
    // A new wallet reads the whole public chain first, which takes about 15 minutes.
    console.log(`Syncing ${address} with the Preview testnet.`);
    await new Promise((resolve, reject) => provider.wallet.state().subscribe({ next: ({ isSynced }) => isSynced && resolve(), error: reject }));
    if (await waitForFunds(provider.wallet, environment, false, provider.unshieldedKeystore) === 0n) throw new Error("That wallet holds no test NIGHT. Get some for its address from the Preview faucet.");
    // Fees are paid in DUST, which the registered NIGHT makes over time.
    await new Promise((resolve, reject) => provider.wallet.state().subscribe({ next: ({ dust }) => dust.availableCoins.length && dust.balance(new Date()) > 0n && resolve(), error: reject }));
  }
  return { provider, api: new DAppConnectorWalletAdapter(provider, environment) };
}

export const providersFor = (provider, build, store) => initializeMidnightProviders(provider, environment, { privateStateStoreName: store, zkConfigPath: build });
