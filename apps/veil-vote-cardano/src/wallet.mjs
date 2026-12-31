// Cardano wallets in this browser, through the standard interface (CIP-30).
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { readAddressBytes } from "./cardano.mjs";

export function findWallets(cardano = globalThis.cardano) {
  const seen = new Set();
  return Object.entries(cardano ?? {}).filter(([, wallet]) => {
    if (typeof wallet?.enable !== "function" || typeof wallet.name !== "string" || seen.has(wallet.name)) return false;
    seen.add(wallet.name);
    return true;
  }).map(([id, { name, icon }]) => ({ id, name, icon: /^data:image\//.test(icon ?? "") ? icon : undefined }));
}

const explain = (error) => {
  if (error?.code === 2 || error?.code === 3 || error?.code === -3) return new Error("You said no in the wallet, so nothing happened.");
  return error instanceof Error ? error : new Error(error?.info || error?.message || "The wallet did not answer.");
};

/** Asks the wallet for its stake address. Returns { tag, hash, sign(text) }. */
export async function connect(id, cardano = globalThis.cardano) {
  try {
    const api = await cardano[id].enable();
    const [address] = await api.getRewardAddresses();
    if (!address) throw new Error("This wallet has no stake address to sign in with.");
    return { ...readAddressBytes(hexToBytes(address)), sign: async (text) => {
      try { return await api.signData(address, bytesToHex(utf8ToBytes(text))); } catch (error) { throw explain(error); }
    } };
  } catch (error) { throw explain(error); }
}
