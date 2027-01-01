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

// 1AM refuses a transaction while its last one is settling, which takes about a minute.
const STILL_BUSY = /already pending|isn['’]t spendable yet/i;
const NO_FUNDS = /insufficient|not enough|\bdust\b/i;
const said = (error) => [error?.reason, error?.message ?? (typeof error === "string" ? error : "")].filter(Boolean).join(" ");

/** Asks again while the wallet is busy. Each try makes its owner approve again, so the first wait is a full minute. */
export async function sendWithWallet(api, transaction, { onWait = () => {}, onAsk = () => {}, pause = 60_000, tries = 4 } = {}) {
  const hex = toHex(transaction.serialize());
  const addFee = async (left) => {
    onAsk();
    try { return await api.balanceUnsealedTransaction(hex, { payFees: true }); } catch (error) {
      const words = said(error);
      if (STILL_BUSY.test(words)) {
        if (left <= 1) throw new KeyholdersError("Your wallet is still finishing its last transaction, so nothing was sent. Wait a minute and try again.", { cause: error });
        onWait();
        await new Promise((resolve) => setTimeout(resolve, pause));
        return addFee(left - 1);
      }
      if (NO_FUNDS.test(words)) throw new KeyholdersError("Your wallet has too little test DUST for the fee, so nothing was sent. In Lace, get free test NIGHT, turn on DUST generation and give it some minutes. 1AM pays the test fees for you.", { cause: error });
      throw error;
    }
  };
  const { tx } = await addFee(tries);
  await api.submitTransaction(tx);
}
