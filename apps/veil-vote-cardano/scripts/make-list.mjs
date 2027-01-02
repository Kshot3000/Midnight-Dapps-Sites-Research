// Builds the list of who may sign in to a ballot, from public Cardano data: every
// wallet that had enough ADA staked in one epoch, with its size rounded down.
// Reads the free Koios API, slowly enough for its public limits. Usage:
//   node scripts/make-list.mjs mainnet 676 100
//   node scripts/make-list.mjs preprod 333 1
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readStakeAddress } from "../src/cardano.mjs";
import { packList, sizeOf } from "../src/lists.mjs";

const [network, epoch, least] = process.argv.slice(2);
const API = { preprod: "https://preprod.koios.rest/api/v1", mainnet: "https://api.koios.rest/api/v1" }[network];
if (!API || ![epoch, least].every((each) => /^\d+$/.test(each ?? ""))) throw new Error("Usage: node scripts/make-list.mjs <preprod|mainnet> <epoch> <least ADA>");

// The public tier takes 100 questions in 10 seconds. This asks at most 50.
let next = 0;
async function get(path, tries = 8) {
  for (let left = tries; ; left--) {
    const wait = Math.max(0, next - Date.now());
    next = Math.max(next, Date.now()) + 200;
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const response = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(40_000) });
      if (response.ok) return await response.json();
      if (left <= 1) throw new Error(`Koios answered ${response.status} for ${path}`);
    } catch (error) { if (left <= 1) throw error; }
    await new Promise((resolve) => setTimeout(resolve, 3000 * (tries - left + 1)));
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

// In the epoch that is running, only pools with stake matter. For an older one, pools that have closed since matter too.
const [{ epoch_no: running }] = await get("tip");
const pools = (await pages(`pool_list?select=pool_id_bech32&order=pool_id_bech32${Number(epoch) === running ? "&active_stake=not.is.null" : ""}`)).map(({ pool_id_bech32: id }) => id);
const accounts = new Map();
// Koios keeps amounts as text, so it can only be asked for those with enough digits.
const digits = encodeURIComponent(`^\\d{${least.length + 6},}$`);
let scripts = 0, done = 0, total = 0n;
const queue = [...pools];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let pool; (pool = queue.pop());) {
    for (const { stake_address: address, amount } of await pages(`pool_delegators_history?_pool_bech32=${pool}&_epoch_no=${epoch}&amount=match.${digits}&select=stake_address,amount&order=stake_address`)) {
      const ada = BigInt(amount) / 1_000_000n;
      if (ada < BigInt(least)) continue;
      total += ada;
      try { accounts.set(Buffer.from(readStakeAddress(address).hash).toString("hex"), ada); } catch { scripts++; }
    }
    if (++done % 200 === 0) console.log(`${done} of ${pools.length} pools, ${accounts.size} wallets`);
  }
}));

const folder = new URL(`../public/lists/${network}-${epoch}/`, import.meta.url);
await mkdir(folder, { recursive: true });
const parts = packList([...accounts].map(([hash, ada]) => ({ hash: Buffer.from(hash, "hex"), size: sizeOf(ada) })));
const hashes = [];
for (const [index, bytes] of parts.entries()) {
  hashes.push(createHash("sha256").update(bytes).digest("hex"));
  await writeFile(new URL(`${index.toString(16).padStart(2, "0")}.bin`, folder), bytes);
}
const about = `${JSON.stringify({ network, epoch: Number(epoch), least: Number(least), wallets: accounts.size, parts: hashes }, null, 1)}\n`;
await writeFile(new URL("about.json", folder), about);
console.log(`${accounts.size} wallets, ${scripts} script accounts left out, ${total} ADA between all of them. Fingerprint ${createHash("sha256").update(about).digest("hex")}`);
