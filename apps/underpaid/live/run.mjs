// The whole app on a real node with real proofs: deploy, give up control of the
// contract, take five people from joining to their average, and let two of them
// speak up.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { inviteKey, newSeat, randomBytes, readGroup, witnesses } from "../src/contract.mjs";
import { toHex } from "../src/hex.mjs";
import { readTotal } from "../src/total.mjs";
import { fetchState } from "../../upgrade-check/src/chain.mjs";
import { readContract } from "../../keyholders/src/contract.mjs";
import { importKey } from "../../keyholders/src/keys.mjs";
import { buildTransaction, createProposal, signProposal } from "../../keyholders/src/proposal.mjs";
import { sendWithWallet } from "../../keyholders/src/wallet.mjs";
import { environment, openWallet, providersFor } from "./network.mjs";
import { Contract, ledger } from "./managed/underpaid/contract/index.js";

// A build of its own, so the contract and Midnight.js load the same runtime.
const build = fileURLToPath(new URL("./managed/underpaid", import.meta.url));
const PAYS = [58_000, 71_500, 64_000, 90_000, 61_200];

export async function run({ provider, api }) {
  const providers = providersFor(provider, build, `underpaid-${Date.now()}`);
  const compiledContract = CompiledContract.make("Underpaid", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(build));
  const record = new URL(`./last-run-${environment.networkId}.json`, import.meta.url);
  // With UNDERPAID_CONTINUE set, a new group is made on the recorded contract.
  let { address, steps, circuits } = process.env.UNDERPAID_CONTINUE ? JSON.parse(await readFile(record, "utf8")) : { steps: [] };
  let group;
  const save = () => writeFile(record, `${JSON.stringify({ network: environment.networkId, date: new Date().toISOString(), address, group, circuits, steps }, null, 2)}\n`);
  const step = async (text, work) => {
    const started = Date.now();
    const result = await work();
    const seconds = Math.round((Date.now() - started) / 1000);
    steps.push({ step: text, seconds, tx: result?.public?.txHash ?? result?.deployTxData?.public.txHash });
    console.log(`✓ ${text} (${seconds} s)`);
    await save();
    return result;
  };
  const refuse = async (text, work, reason) => {
    await assert.rejects(work, (error) => reason.test(`${error?.cause ?? ""}${error}`));
    steps.push({ step: text });
    console.log(`✓ ${text}`);
    await save();
  };

  if (!address) {
    const deployed = await step("deployed", () => deployContract(providers, { compiledContract, privateStateId: "deployer", initialPrivateState: {} }));
    address = deployed.deployTxData.public.contractAddress;
    console.log(address);
    // Anyone who runs this can check that the page proves with the same circuits.
    circuits = {};
    for (const file of (await readdir(`${build}/keys`)).filter((name) => name.endsWith(".verifier")).sort()) {
      circuits[file.replace(".verifier", "")] = createHash("sha256").update(await readFile(`${build}/keys/${file}`)).digest("hex");
    }
    await step("gave up control, so nobody can change the contract's rules", async () => {
      const read = async () => readContract((await fetchState({ url: environment.indexer, address })).bytes);
      const before = await read();
      const proposal = await createProposal({ network: environment.networkId, address, contract: before, authority: { committee: [], threshold: 1 } });
      const signed = signProposal(proposal, before, importKey(JSON.stringify(deployed.deployTxData.private.signingKey)));
      await sendWithWallet(api, await buildTransaction(signed, before, environment.networkId));
      for (let tries = 0; tries < 180; tries += 1) {
        const now = await read();
        if (now.counter > before.counter) { assert.deepEqual([now.committee.length, now.threshold], [0, 1]); return; }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      throw new Error("The change did not reach the chain in three minutes.");
    });
  }

  // Each person is a separate private state, as if on their own computer.
  const run = randomBytes();
  const as = (name, initialPrivateState) => findDeployedContract(providers, { compiledContract, contractAddress: address, privateStateId: `${toHex(run).slice(0, 8)}-${name}`, initialPrivateState });
  const read = async () => readGroup(ledger((await providers.publicDataProvider.queryContractState(address)).contractState.deserialize({ v9: ContractState }).data), id);

  const id = randomBytes(), invite = randomBytes();
  group = toHex(id);
  const opener = await as("opener", { opener: randomBytes() });
  await step("group opened", () => opener.callTx.openGroup(id, inviteKey(invite), 30_000n, 250_000n));
  const people = [];
  for (const [index, pay] of PAYS.entries()) people.push(await as(`person-${index}`, { invite, seat: newSeat(pay) }));
  const stranger = await as("stranger", { invite: randomBytes(), seat: newSeat(60_000) });
  await refuse("someone without the invite is refused", () => stranger.callTx.join(id), /invite is not for this group/);
  for (const [index, person] of people.entries()) await step(`person ${index + 1} joined`, () => person.callTx.join(id));
  await refuse("only the opener can close the list", () => stranger.callTx.closeSeats(id), /missing|Only the person/);
  await step("list closed", () => opener.callTx.closeSeats(id));
  for (const [index, person] of people.entries()) {
    if (index === people.length - 1) {
      const waiting = await read();
      assert.throws(() => readTotal(waiting), /Not everyone/);
      await refuse("with one person missing, there is no average to read", () => opener.callTx.openTotal(id, 1n), /Not everyone/);
    }
    await step(`person ${index + 1} added their pay, locked`, () => person.callTx.addPay(id, BigInt(index)));
  }
  const total = await readTotal(await read());
  assert.equal(total, PAYS.reduce((a, b) => a + b));
  await step("total opened", () => opener.callTx.openTotal(id, BigInt(total)));
  const average = total / PAYS.length;
  for (const [index, pay] of PAYS.entries()) {
    if (pay < average * .9) await step(`one person proved they are paid at least 10% under the average`, () => people[index].callTx.speakUp(id, 10n));
  }
  await refuse("nobody can speak up twice", () => people[0].callTx.speakUp(id, 10n), /already spoken up/);
  await refuse("someone paid above the average can't speak up", () => people[3].callTx.speakUp(id, 0n), /not that far below/);
  const last = await read();
  assert.deepEqual([last.stage, last.total, last.claims[10]], ["done", total, 2]);
  steps.push({ step: `the chain shows ${PAYS.length} people, an average of ${average.toLocaleString("en-US")} and 2 who are paid at least 10% under it` });
  await save();
  console.log("done", address);
  return address;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await run(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
