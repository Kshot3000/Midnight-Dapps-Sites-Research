// The contract that visitors can answer on from the page: deploys it, adds the
// practice receipts they borrow, and opens a round for them to answer.
//
//   node open.mjs deploy          deploy, list the shop, write ../data/open-comparison.json
//   node open.mjs receipts 5      add five more practice receipts, about a minute each
//   node open.mjs round 2500      open a comparison with $25 ranges, and its claim
//   node open.mjs crowd           answer with every second receipt, so visitors have a crowd to compare with
//
// Each receipt answers a round once. When they run out, open another round with
// another width. SAMEPRICE_SECRETS names the file for the organiser's secret.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { currentRound, practiceReceipts, whatIsLeft } from "../src/borrow.mjs";
import { comparisonOf, organiserKey, proofInput, shopId, witnesses } from "../src/contract.mjs";
import { readEmail } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { environment, openWallet, providersFor } from "./network.mjs";
import { Contract, ledger } from "./managed/same-price/contract/index.js";

const SHOP = "st-elm-hospital.example";
const build = fileURLToPath(new URL("./managed/same-price", import.meta.url));
const publicFile = process.env.SAMEPRICE_OPEN_FILE ?? fileURLToPath(new URL("../data/open-comparison.json", import.meta.url));
const demo = JSON.parse(await readFile(new URL("../data/demo.json", import.meta.url), "utf8"));
const readOpen = async () => JSON.parse(await readFile(publicFile, "utf8"));
const save = (value) => writeFile(publicFile, `${JSON.stringify(value, null, 2)}\n`);
const random = () => crypto.getRandomValues(new Uint8Array(32));

// The proof server keeps big keys in memory and can run out of it on a computer
// with 16 GB. This command, such as "docker restart proof-server", empties it.
async function freshProofServer() {
  if (!process.env.SAMEPRICE_RESTART_PROOF_SERVER) return;
  execSync(process.env.SAMEPRICE_RESTART_PROOF_SERVER, { stdio: "ignore" });
  for (let tries = 0; tries < 60; tries++) {
    if (await fetch(`${environment.proofServer}/version`).then(({ ok }) => ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("The proof server did not come back.");
}

async function timed(text, work) {
  const started = Date.now();
  const result = await work();
  console.log(`✓ ${text} (${Math.round((Date.now() - started) / 1000)} s)`);
  return result;
}

function tools(provider) {
  const providers = providersFor(provider, build, `same-price-open-${Date.now()}`);
  const compiledContract = CompiledContract.make("SamePrice", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(build));
  let states = 0;
  return {
    providers, compiledContract,
    as: (contractAddress, initialPrivateState) => findDeployedContract(providers, { compiledContract, contractAddress, privateStateId: `state-${states++}`, initialPrivateState }),
    read: async (address) => ledger((await providers.publicDataProvider.queryContractState(address)).contractState.deserialize({ v9: ContractState }).data),
  };
}

export async function deploy({ provider }) {
  if (!process.env.SAMEPRICE_SECRETS) throw new Error("Set SAMEPRICE_SECRETS to a file outside this repository.");
  const { providers, compiledContract } = tools(provider), organiserSecret = random();
  const shop = demo.shops.find(({ domain }) => domain === SHOP);
  const deployed = await timed("deployed", () => deployContract(providers, {
    compiledContract, privateStateId: "organiser", initialPrivateState: { organiserSecret }, args: [organiserKey(organiserSecret)],
  }));
  const address = deployed.deployTxData.public.contractAddress;
  await writeFile(process.env.SAMEPRICE_SECRETS, `${JSON.stringify({ address, organiserSecret: Buffer.from(organiserSecret).toString("hex") })}\n`, { mode: 0o600 });
  await timed(`listed ${shop.name}`, () => deployed.callTx.setShop(shopId(SHOP), toBig(Buffer.from(shop.modulus, "base64"))));
  await save({ network: environment.networkId, address, opened: new Date().toISOString(), shop: SHOP, seed: Buffer.from(random()).toString("hex"), rounds: [] });
  console.log(address);
  return address;
}

export async function receipts({ provider }, howMany) {
  const open = await readOpen(), { as, read } = tools(provider);
  let done = 0;
  for (const { index, raw, secret, details, entry } of await practiceReceipts(open, demo)) {
    if (done >= howMany) break;
    if ((await read(open.address)).entries.findPathForLeaf(entry)) continue;
    await freshProofServer();
    const person = await as(open.address, { email: proofInput(await readEmail(raw)), secret, details });
    await timed(`practice receipt ${index + 1} added`, () => person.callTx.addReceipt(shopId(SHOP)));
    done++;
  }
  return done;
}

export async function round({ provider }, { stepCents = 2_500, lowCents = 2_000, overCents = 20_000, needed = 6 } = {}) {
  const open = await readOpen(), { as } = tools(provider), { item } = demo.shops.find(({ domain }) => domain === SHOP);
  const next = { ...open, rounds: [...open.rounds, { lowCents, stepCents, overCents, needed }] }, now = currentRound(next, demo);
  const anyone = await as(open.address, {});
  await timed("comparison opened", () => anyone.callTx.openComparison(comparisonOf({ shop: SHOP, item, month: demo.month, lowCents, stepCents })));
  await timed("claim opened", () => anyone.callTx.openClaim({ comparison: now.comparison, overCents: BigInt(overCents), needed: BigInt(needed) }));
  await save(next);
}

/** Half of the receipts answer first, and half of the claim's people join it. */
export async function crowd({ provider }) {
  const open = await readOpen(), now = currentRound(open, demo), { as, read } = tools(provider);
  let joiners = Math.floor(now.needed / 2);
  for (const receipt of (await practiceReceipts(open, demo)).filter(({ index }) => index % 2)) {
    const { added, counted, joined, canJoin, bar, secret, details, index } = whatIsLeft(receipt, now, await read(open.address));
    if (!added) continue;
    const person = await as(open.address, { secret, details });
    if (!counted) await timed(`practice receipt ${index + 1} compared`, () => person.callTx.countPrice(now.comparison, BigInt(bar)));
    if (!canJoin || joiners-- <= 0) continue;
    if (!joined) await timed(`practice receipt ${index + 1} joined the claim`, () => person.callTx.joinClaim(now.claim));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [job, argument] = process.argv.slice(2);
  const jobs = {
    deploy, crowd,
    receipts: (wallet) => receipts(wallet, Number(argument ?? 1)),
    round: (wallet) => round(wallet, { stepCents: Number(argument ?? 2_500) }),
  };
  assert.ok(jobs[job], "Use deploy, receipts <how many>, round <cents> or crowd.");
  const wallet = await openWallet();
  await jobs[job](wallet);
  await wallet.provider.stop();
  process.exit(0);
}
