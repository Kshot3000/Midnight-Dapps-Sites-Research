// Runs apps' contracts on the Preview testnet: node run.mjs [app ...]
// Everything in a run is made up, and the tokens have no value. See README.md.
import { readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { writeNotes } from "./notes.mjs";
import { openWallet } from "./wallet.mjs";
import { runApp } from "./scenario.mjs";

export const APPS = readdirSync(new URL("./apps/", import.meta.url)).map((name) => name.replace(".mjs", ""));

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const chosen = process.argv.slice(2);
  const unknown = chosen.filter((app) => !APPS.includes(app));
  if (unknown.length) throw new Error(`No testnet run for ${unknown.join(", ")}. Choose from: ${APPS.join(", ")}.`);
  if (!process.env.TESTNET_SEED_FILE) throw new Error('Set TESTNET_SEED_FILE to a file outside this repository that holds {"seed": "<64 hex characters>"}.');

  const wallet = await openWallet(process.env.TESTNET_SEED_FILE);
  const failed = [];
  for (const app of chosen.length ? chosen : APPS) {
    try { await runApp(wallet, app); await writeNotes(app); } catch (error) { failed.push(app); console.error(`✗ ${app}`, error); }
  }
  await wallet.stop();
  console.log(failed.length ? `Failed: ${failed.join(", ")}` : "All passed.");
  process.exit(failed.length ? 1 : 0);
}
