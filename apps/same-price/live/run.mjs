// The whole app on a real node with real proofs: deploy, list the shops, add
// signed receipts, compare them, and make a claim together.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { barFor, claimId, comparisonId, comparisonOf, detailsOf, organiserKey, proofInput, readLedger, shopId, witnesses } from "../src/contract.mjs";
import { readEmail, readReceipt } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { environment, openWallet, providersFor } from "./network.mjs";
import { Contract, ledger } from "./managed/same-price/contract/index.js";

// A build of its own, so the contract and Midnight.js load the same runtime.
const build = fileURLToPath(new URL("./managed/same-price", import.meta.url));
// How many receipts to add for each shop. One takes about a minute.
const COUNTS = { "lantern-market.example": 8, "st-elm-hospital.example": 5 };
const random = () => crypto.getRandomValues(new Uint8Array(32));

export async function run({ provider }) {
  const demo = JSON.parse(await readFile(new URL("../data/demo.json", import.meta.url), "utf8"));
  const providers = providersFor(provider, build, `same-price-${Date.now()}`);
  const compiledContract = CompiledContract.make("SamePrice", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(build));
  const record = new URL(`./last-run-${environment.networkId}.json`, import.meta.url);
  // A long run can stop halfway. With SAMEPRICE_CONTINUE set it goes on with the recorded contract, at the next shop.
  let { address, steps } = process.env.SAMEPRICE_CONTINUE ? JSON.parse(await readFile(record, "utf8")) : { steps: [] };
  const save = () => writeFile(record, `${JSON.stringify({ network: environment.networkId, date: new Date().toISOString(), address, steps }, null, 2)}\n`);
  const step = async (text, work) => {
    const started = Date.now();
    const result = await work();
    const seconds = Math.round((Date.now() - started) / 1000);
    steps.push({ step: text, seconds, tx: result?.public?.txHash ?? result?.deployTxData?.public.txHash });
    console.log(`✓ ${text} (${seconds} s)`);
    await save();
    return result;
  };
  const note = (text) => { steps.push({ step: text }); console.log(`✓ ${text}`); return save(); };
  const refuse = async (text, work, reason) => {
    await assert.rejects(work, (error) => reason.test(`${error?.cause ?? ""}${error}`));
    await note(text);
  };

  if (!address) {
    const organiserSecret = random();
    const deployed = await step("deployed", () => deployContract(providers, {
      compiledContract, privateStateId: "organiser", initialPrivateState: { organiserSecret }, args: [organiserKey(organiserSecret)],
    }));
    address = deployed.deployTxData.public.contractAddress;
    console.log(address);
    for (const shop of demo.shops) await step(`listed ${shop.name}`, () => deployed.callTx.setShop(shopId(shop.domain), toBig(Buffer.from(shop.modulus, "base64"))));
  }
  // Each person is a separate private state, as if on their own computer.
  const as = (privateStateId, initialPrivateState) => findDeployedContract(providers, { compiledContract, contractAddress: address, privateStateId, initialPrivateState });
  const read = async () => readLedger(ledger((await providers.publicDataProvider.queryContractState(address)).contractState.deserialize({ v9: ContractState }).data));

  const anyone = await as("anyone", {});
  const finished = (await read()).claims.map(({ comparison }) => Buffer.from(comparison).toString("hex"));
  for (const shop of demo.shops.filter(({ domain }) => COUNTS[domain])) {
    const id = shopId(shop.domain);
    const question = comparisonOf({ ...shop, shop: shop.domain, month: demo.month });
    const comparison = comparisonId(question);
    if (finished.includes(Buffer.from(comparison).toString("hex"))) continue;
    // Spread the picks out so the prices differ.
    const raws = [shop.you, ...Array.from({ length: COUNTS[shop.domain] - 1 }, (_, index) => shop.others[index * 3])];
    const people = [];
    for (const [index, raw] of raws.entries()) {
      const email = await readEmail(raw);
      const receipt = readReceipt(email);
      const person = await as(`${shop.domain}-${index}`, { email: proofInput(email), secret: random(), details: detailsOf(receipt) });
      if (index === 0) {
        const edited = await readEmail(raw.replace(/at \$\d{4}/, "at $0001"));
        const cheat = await as(`${shop.domain}-cheat`, { email: proofInput(edited), secret: random(), details: detailsOf(readReceipt(edited)) });
        await refuse(`${shop.name}: a receipt with a changed price is refused`, () => cheat.callTx.addReceipt(id), /did not sign this email/);
      }
      await step(`${shop.name}: receipt ${index + 1} of ${raws.length} added`, () => person.callTx.addReceipt(id));
      people.push({ person, cents: receipt.cents });
    }
    await refuse(`${shop.name}: the same receipt again is refused`, () => people[0].person.callTx.addReceipt(id), /already been added/);
    await step(`${shop.name}: comparison opened`, () => anyone.callTx.openComparison(question));
    for (const [index, { person, cents }] of people.entries()) {
      await step(`${shop.name}: price ${index + 1} of ${raws.length} counted`, () => person.callTx.countPrice(comparison, BigInt(barFor(cents, shop))));
    }
    const sorted = people.toSorted((a, b) => b.cents - a.cents);
    const claim = { comparison, overCents: BigInt(sorted[3].cents), needed: 3n };
    await step(`${shop.name}: claim opened`, () => anyone.callTx.openClaim(claim));
    for (const [index, { person }] of sorted.slice(0, 3).entries()) await step(`${shop.name}: person ${index + 1} joined the claim`, () => person.callTx.joinClaim(claimId(claim)));
    await refuse(`${shop.name}: someone who paid less can't join`, () => sorted[3].person.callTx.joinClaim(claimId(claim)), /did not pay more/);

    const now = await read();
    const seen = now.comparisons.find((entry) => entry.shop === shop.domain);
    assert.equal(seen.counts.reduce((a, b) => a + b), raws.length);
    for (const { cents } of people) assert.ok(seen.counts[barFor(cents, shop)] > 0);
    assert.equal(now.claims.find((entry) => Buffer.from(entry.comparison).equals(Buffer.from(comparison))).supporters, 3);
    await note(`${shop.name}: the chain shows ${raws.length} prices and a claim proven by 3 people`);
  }
  return address;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await run(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
