// Finds Midnight wallets in the browser through the standard DApp Connector.
export const NETWORK = "preview";

export function findWallets(host = globalThis) {
  return Object.values(host.midnight ?? {}).filter((wallet) => typeof wallet?.connect === "function")
    .map((wallet) => ({ name: String(wallet.name || "Wallet").slice(0, 40).replace(/^./u, (letter) => letter.toUpperCase()), connect: (network) => wallet.connect(network) }));
}

export async function connectWallet(wallet) {
  const api = await wallet.connect(NETWORK);
  const { networkId } = await api.getConfiguration();
  if (networkId !== NETWORK) throw new Error(`Your wallet is on ${networkId}. Switch it to Preview, the test network, and try again.`);
  return api;
}
