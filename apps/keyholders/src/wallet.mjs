// Hands the finished transaction to a wallet through the standard Midnight
// DApp Connector. The wallet adds the fee, asks its owner and sends it.
import { KeyholdersError, toHex } from "./hex.mjs";

export const TESTNETS = ["preview", "preprod", "undeployed"];

export function findWallets(host = globalThis) {
  return Object.values(host.midnight ?? {}).filter((wallet) => typeof wallet?.connect === "function")
    .map((wallet) => ({ name: String(wallet.name || "Wallet").slice(0, 40).replace(/^./u, (letter) => letter.toUpperCase()), connect: (network) => wallet.connect(network) }));
}

export async function connectWallet(wallet, network) {
  if (!TESTNETS.includes(network)) throw new KeyholdersError("Keyholders sends to test networks only.");
  const api = await wallet.connect(network);
  const { networkId } = await api.getConfiguration();
  if (networkId !== network) throw new KeyholdersError(`Your wallet is on ${networkId}, but this contract is on ${network}. Switch the wallet's network first.`);
  return api;
}

export async function sendWithWallet(api, transaction) {
  const { tx } = await api.balanceUnsealedTransaction(toHex(transaction.serialize()), { payFees: true });
  await api.submitTransaction(tx);
}
