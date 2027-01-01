// The Eligibility contract that visitors answer on from the page. Deploys it and
// issues the practice cards they borrow. Needs the same things as run.mjs, and
// OPEN_SECRETS, a file outside this repository for the issuer's secret.
//
//   TESTNET_SEED_FILE=… OPEN_SECRETS=… node open-eligibility.mjs
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { practiceCards } from "../../apps/eligibility/src/practice-cards.mjs";
import scenario from "./apps/eligibility.mjs";
import { random } from "./scenario.mjs";
import { loadContract, openWallet } from "./wallet.mjs";

// The issuer's own counter, which nobody moves here. The cards don't run out.
const LAST_PERIOD = 1_000_000;

export async function openEligibility(wallet) {
  const contract = await loadContract(wallet, "eligibility", scenario.witnesses), issuer = random();
  const deployed = await contract.deploy([contract.pure.issuerKey(issuer)]);
  await writeFile(process.env.OPEN_SECRETS, `${JSON.stringify({ address: deployed.address, issuer: Buffer.from(issuer).toString("hex") })}\n`, { mode: 0o600 });
  const open = { network: "preview", address: deployed.address, opened: new Date().toISOString(), expiresAtEpoch: LAST_PERIOD, seed: randomBytes(32).toString("hex") };
  const vouch = await deployed.as({ issuer });
  for (const { name, age, commitment } of await practiceCards(open)) {
    await vouch.issue(commitment, BigInt(LAST_PERIOD));
    console.log(`✓ ${name}, ${age}`);
  }
  await writeFile(new URL("../../apps/eligibility/data/open-contract.json", import.meta.url), `${JSON.stringify(open, null, 2)}\n`);
  return open;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ["TESTNET_SEED_FILE", "OPEN_SECRETS"]) if (!process.env[name]) throw new Error(`Set ${name}. See the top of this file.`);
  const wallet = await openWallet(process.env.TESTNET_SEED_FILE);
  console.log((await openEligibility(wallet)).address);
  await wallet.stop();
  process.exit(0);
}
