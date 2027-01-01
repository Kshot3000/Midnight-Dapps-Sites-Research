// Runs an app through the sender its own page uses, with the test wallet of
// these scripts in place of a browser wallet and the proof server in place of
// the browser's prover. For contracts that hold money: the page's sender knows
// which coins a call moves. Needs the app's `npm run keys`.
import { readFileSync } from "node:fs";
import { httpClientProvingProvider } from "@midnight-ntwrk/midnight-js-http-client-proof-provider";
import { DAppConnectorWalletAdapter } from "@midnight-ntwrk/testkit-js";
import { gunzipSync } from "node:zlib";

const INDEXER = "https://indexer.preview.midnight.network/api/v4/graphql";

/** The newest thing that happened to a contract, as the public indexer tells it. */
export async function lastAction(address) {
  const query = "query ($address: HexEncoded!) { contract(address: $address) { actions(limit: 1) { transaction { hash block { height } } } } }";
  const { data } = await (await fetch(INDEXER, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables: { address } }) })).json();
  const [{ transaction }] = data.contract.actions;
  return { txId: transaction.hash, blockHeight: transaction.block.height };
}

/** The test wallet behind the interface browser wallets have, as Midnight's own test kit puts it. Takes that adapter too. */
export async function walletApi(provider) {
  const api = provider.walletProvider ? provider : new DAppConnectorWalletAdapter(provider, { networkId: "preview" }), { wallet } = api.walletProvider;
  const { shieldedCoinPublicKey, shieldedEncryptionPublicKey } = await api.getShieldedAddresses();
  /** Waits until the wallet has seen its last transaction land. Before that, its change is missing. */
  const settled = () => new Promise((resolve, reject) => {
    let seen;
    const stop = setTimeout(() => { seen?.unsubscribe(); reject(new Error("The wallet didn't see its last transaction land.")); }, 300_000);
    seen = wallet.state().subscribe(({ isSynced, dust, shielded }) => {
      if (isSynced && dust.availableCoins.length && !dust.pendingCoins.length && !shielded.pendingCoins.length) { clearTimeout(stop); resolve(); setTimeout(() => seen.unsubscribe()); }
    });
  });
  return Object.assign(api, {
    settled,
    keys: { coinPublicKey: shieldedCoinPublicKey, encryptionPublicKey: shieldedEncryptionPublicKey },
    holds: async (token) => (await api.getShieldedBalances())[token] ?? 0n,
  });
}

/** The proof server, with the same key files the page serves. */
export function serverProver(app) {
  const keys = new URL(`../../apps/${app}/public/keys/`, import.meta.url), file = (name) => new Uint8Array(readFileSync(new URL(name, keys)));
  const proving = httpClientProvingProvider(process.env.MIDNIGHT_PROOF_SERVER ?? "http://127.0.0.1:6300", {
    get: async (circuit) => ({ circuitId: circuit, proverKey: new Uint8Array(gunzipSync(file(`${circuit}.prover.packed`))), verifierKey: file(`${circuit}.verifier`), zkir: file(`${circuit}.bzkir`) }),
  });
  // It finds no file here for Midnight's own circuits for coins. The server has those.
  return { ...proving, verifierKey: async (circuit) => file(`${circuit}.verifier`) };
}

/**
 * An app's contract for runApp, like loadContract in wallet.mjs, but sent the way the app's page sends it.
 * read: the app's readContract for an address. In `as`, `coin` is the coin that the contract pays from, if it does.
 * For a sender that puts several calls in one transaction, `together` takes them as [secrets, circuit, ...args].
 */
export async function loadForPage(provider, app, { contract, pure, sender, read }) {
  const api = await walletApi(provider), prover = serverProver(app), hex = (bytes) => Buffer.from(bytes).toString("hex");
  const send = async (options) => { await api.settled(); await sender.call({ api, network: "preview", prover, payee: api.keys, ...options }); return { status: "SucceedEntirely", ...await lastAction(options.address) }; };
  return {
    pure, wallet: api, circuits: Object.keys(contract.provableCircuits),
    /** A call to a contract that isn't the app's own. Only the wallet shows that it happened. */
    async other(contract, address, circuit, privateState, landed) { return send({ contract, address, circuit, privateState, landed: () => landed(api) }); },
    async deploy(args) {
      await api.settled();
      const address = await sender.deploy({ api, network: "preview", contract, args, prover, onAddress() {} });
      for (let tries = 60; ; tries--) { try { await read(address); break; } catch (error) { if (!tries) throw error; await new Promise((resolve) => setTimeout(resolve, 3000)); } }
      return {
        address, prover, transaction: await lastAction(address),
        read: async () => (await read(address)).ledger,
        together: async (calls) => {
          const before = hex((await read(address)).bytes);
          return send({ contract, address, calls: calls.map(([privateState, circuit, ...args]) => ({ circuit, privateState, args })), payees: [api.keys], read, landed: ({ bytes }) => hex(bytes) !== before });
        },
        as: ({ coin, ...privateState }) => new Proxy({}, { get: (_, circuit) => circuit === "then" ? undefined : async (...args) => {
          const before = hex((await read(address)).bytes);
          return { public: await send({ contract, address, circuit, privateState, coin, args, read, landed: ({ bytes }) => hex(bytes) !== before }) };
        } }),
      };
    },
  };
}
