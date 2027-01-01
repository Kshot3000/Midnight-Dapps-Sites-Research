// Cardano wallets in this browser, through the standard interface (CIP-30).
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { readAddressBytes } from "./cardano.mjs";

export function findWallets(cardano = globalThis.cardano) {
  const seen = new Set();
  return Object.entries(cardano ?? {}).filter(([, wallet]) => {
    if (typeof wallet?.enable !== "function" || typeof wallet.name !== "string" || seen.has(wallet.name)) return false;
    seen.add(wallet.name);
    return true;
  }).map(([id, { name, icon }]) => ({ id, name: name.charAt(0).toUpperCase() + name.slice(1), icon: /^data:image\//.test(icon ?? "") ? icon : undefined }));
}

const notReady = () => new Error("Your wallet didn’t give its stake address. Open it, check that an account is selected and has finished loading, then try again.");
const explain = (error, signing = false) => {
  if (error?.code === -3 || (signing && error?.code === 3)) return new Error("You said no in the wallet, so nothing happened.");
  if (signing && error?.code === 2) return new Error("This wallet can’t sign with its stake address. Try another Cardano wallet.");
  return error instanceof Error ? error : new Error(error?.info || error?.message || "The wallet did not answer.");
};

// CIP-30's "account changed" (-4) asks the page to connect again. Eternl sends it
// after the person picks another account.
async function rewardAddress(wallet) {
  for (let again = true; ; again = false) {
    try {
      const api = await wallet.enable();
      const [address] = await api.getRewardAddresses();
      if (address) return { api, address };
    } catch (error) {
      if (error?.code === -4 && again) continue;
      if (error?.code !== -2 && error?.code !== -4) throw error;
    }
    // Wallets that are still loading give no address, or an error of their own.
    throw notReady();
  }
}

/** Asks the wallet for its stake address. Returns { tag, hash, sign(text) }. */
export async function connect(id, cardano = globalThis.cardano) {
  try {
    const { api, address } = await rewardAddress(cardano[id]);
    return { ...readAddressBytes(hexToBytes(address)), sign: async (text) => {
      try { return await api.signData(address, bytesToHex(utf8ToBytes(text))); } catch (error) { throw explain(error, true); }
    } };
  } catch (error) { throw explain(error); }
}
