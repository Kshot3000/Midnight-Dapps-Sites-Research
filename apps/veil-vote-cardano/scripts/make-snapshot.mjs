// Builds the stake snapshot from public Cardano data: every wallet that had ADA
// staked in the chosen epoch. Reads the free Koios API. Usage:
//   node scripts/make-snapshot.mjs preprod 333
import { writeFile } from "node:fs/promises";
import { bytesToHex } from "@noble/hashes/utils.js";
import { readStakeAddress } from "../src/cardano.mjs";
import { buildSnapshot } from "../src/snapshot.mjs";

const [network = "preprod", epoch] = process.argv.slice(2);
const API = { preprod: "https://preprod.koios.rest/api/v1", mainnet: "https://api.koios.rest/api/v1" }[network];
if (!API || !/^\d+$/.test(epoch ?? "")) throw new Error("Usage: node scripts/make-snapshot.mjs <preprod|mainnet> <epoch>");

async function get(path, tries = 5) {
  for (let left = tries; ; left--) {
    try {
      const response = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(30_000) });
      if (response.ok) return await response.json();
      if (left <= 1) throw new Error(`Koios answered ${response.status} for ${path}`);
    } catch (error) { if (left <= 1) throw error; }
    await new Promise((resolve) => setTimeout(resolve, 2000 * (tries - left + 1)));
  }
}
async function pages(path) {
  const rows = [];
  for (;;) {
    const page = await get(`${path}&limit=1000&offset=${rows.length}`);
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const pools = await pages("pool_list?select=pool_id_bech32&order=pool_id_bech32");
const stake = new Map();
let scripts = 0;
const queue = [...pools];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let pool; (pool = queue.pop());) {
    for (const { stake_address, amount } of await pages(`pool_delegators_history?_pool_bech32=${pool.pool_id_bech32}&_epoch_no=${epoch}&order=stake_address`)) {
      try { stake.set(bytesToHex(readStakeAddress(stake_address).hash), BigInt(amount)); } catch { scripts++; }
    }
  }
}));
// Whole ADA only. Sorted by key hash, so everyone gets the same tree.
const accounts = [...stake].map(([hash, lovelace]) => [hash, lovelace / 1_000_000n]).filter(([, ada]) => ada > 0n).sort(([a], [b]) => (a < b ? -1 : 1));
const { root } = buildSnapshot(accounts.map(([hash, ada]) => ({ hash: Uint8Array.from(Buffer.from(hash, "hex")), ada })));
const total = accounts.reduce((sum, [, ada]) => sum + ada, 0n);
await writeFile(new URL(`../data/${network}-${epoch}.json`, import.meta.url), `${JSON.stringify({ network, epoch: Number(epoch), root: String(root), ada: String(total), accounts: accounts.map(([hash, ada]) => [hash, String(ada)]) }).replaceAll("],[", "],\n[")}\n`);
console.log(`${accounts.length} wallets, ${total} ADA, ${pools.length} pools, ${scripts} script accounts left out. Root ${root}`);
