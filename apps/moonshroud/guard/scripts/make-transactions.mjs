// Writes the practice site's sample transactions with the real ledger
// library. They carry mock proofs, so no network would accept them.
import { writeFile } from "node:fs/promises";
import { sampleTransactions } from "../tests/samples.mjs";

const samples = sampleTransactions();
await writeFile(new URL("../demo/transactions.json", import.meta.url), `${JSON.stringify(Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, v.hex])), null, 2)}\n`);
