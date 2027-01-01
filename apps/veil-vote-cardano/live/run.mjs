// A whole secret ballot on a real node with real proofs: keepers get ready,
// Cardano wallets sign in, vote, and two of three keepers open the totals.
//
// The stake snapshot is real: every wallet with staked test ADA on Cardano's
// Preprod network in one epoch. This script can't sign for those wallets, so it
// adds five practice wallets of its own to the end of the list and votes as them.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ed25519 } from "@noble/curves/ed25519.js";
import { TESTNET, keyHash, readWalletAnswer, signInText, stakeAddress } from "../src/cardano.mjs";
import { CHOICES, ticketFor, witnesses } from "../src/contract.mjs";
import { questionId } from "../src/question.mjs";
import { buildSnapshot } from "../src/snapshot.mjs";
import { publicKeyOf, randomLocks, randomScalar, readTotals } from "../src/tally.mjs";
import { walletSign } from "../tests/helpers.mjs";
import { environment, openWallet, providersFor } from "./network.mjs";
import { Contract, ledger } from "./managed/veil-vote-cardano/contract/index.js";

// A build of its own, so the contract and Midnight.js load the same runtime.
const build = fileURLToPath(new URL("./managed/veil-vote-cardano", import.meta.url));
const QUESTION = "Practice vote: should Cardano's big spending votes be secret ballots?";
const VOTERS = [[1_250n, "yes"], [48_000n, "no"], [310n, "yes"], [2_400_000n, "yes"], [75_500n, "abstain"]];
const MINUTES = Number(process.env.VEILVOTE_MINUTES ?? 25);
// The proof server keeps big keys in memory and can run out of it on a computer
// with 16 GB. This command, such as "docker restart proof-server", empties it.
async function freshProofServer() {
  if (!process.env.VEILVOTE_RESTART_PROOF_SERVER) return;
  execSync(process.env.VEILVOTE_RESTART_PROOF_SERVER, { stdio: "ignore" });
  for (let tries = 0; tries < 60; tries++) {
    if (await fetch(`${environment.proofServer}/version`).then(({ ok }) => ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("The proof server did not come back.");
}
const random = () => crypto.getRandomValues(new Uint8Array(32));

export async function run({ provider }) {
  const providers = providersFor(provider, build, `veil-vote-cardano-${Date.now()}`);
  const compiledContract = CompiledContract.make("VeilVoteCardano", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(build));
  const file = JSON.parse(await readFile(new URL("../data/preprod-333.json", import.meta.url), "utf8"));
  const real = file.accounts.map(([hash, ada]) => ({ hash: Uint8Array.from(Buffer.from(hash, "hex")), ada: BigInt(ada) }));
  const steps = [];
  let address, practiceVoters;
  const save = () => writeFile(new URL(`./last-run-${environment.networkId}.json`, import.meta.url), `${JSON.stringify({ network: environment.networkId, date: new Date().toISOString(), address, question: QUESTION, realWallets: real.length, practiceVoters, steps }, null, 2)}\n`);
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

  const people = VOTERS.map(([ada, choice], index) => {
    const secretKey = random();
    return { secretKey, hash: keyHash(ed25519.getPublicKey(secretKey)), tag: TESTNET, ada, choice, index: real.length + index, secret: random() };
  });
  // The page needs these, in this order, to rebuild the list.
  practiceVoters = people.map(({ hash, tag, ada }) => [stakeAddress(hash, tag), String(ada)]);
  const snapshot = buildSnapshot([...real, ...people]);
  const keepers = [randomScalar(), randomScalar(), randomScalar()];
  const ends = Math.floor(Date.now() / 1000) + MINUTES * 60;

  const deployed = await step("deployed", () => deployContract(providers, {
    compiledContract, privateStateId: "deployer", initialPrivateState: {}, args: [questionId(QUESTION), snapshot.root, BigInt(TESTNET), BigInt(ends), keepers.map(publicKeyOf)],
  }));
  address = deployed.deployTxData.public.contractAddress;
  console.log(address);
  // Each person is a separate private state, as if on their own computer.
  let states = 0;
  const as = (initialPrivateState) => findDeployedContract(providers, { compiledContract, contractAddress: address, privateStateId: `state-${states++}`, initialPrivateState });
  const read = async () => ledger((await providers.publicDataProvider.queryContractState(address)).contractState.deserialize({ v9: ContractState }).data);

  for (const [slot, keeperSecret] of keepers.entries()) await step(`keeper ${slot + 1} is ready`, async () => (await as({ keeperSecret })).callTx.keeperReady(BigInt(slot)));

  const anyone = await as({});
  for (const [index, who] of people.entries()) {
    const name = `voter ${index + 1}`;
    const ticket = ticketFor(who.secret);
    const text = signInText(address, ticket);
    const answer = readWalletAnswer(walletSign(who.secretKey, Uint8Array.of(who.tag, ...who.hash), text, { lace: index % 2 === 1 }), who, text);
    await freshProofServer();
    await step(`${name}: ${stakeAddress(who.hash, who.tag).slice(0, 18)}… proved its key`, () => anyone.callTx.proveKey(answer.key, who.hash));
    const door = await as({ signature: answer.signature, snapshotPath: snapshot.path(who.index) });
    if (index === 0) {
      await refuse("claiming more ADA than the snapshot shows is refused", () => door.callTx[answer.circuit](who.hash, who.ada * 100n, ticket), /not in the snapshot/);
      await refuse("a signature for another ticket is refused", () => door.callTx[answer.circuit](who.hash, who.ada, random()), /did not sign/);
    }
    await freshProofServer();
    await step(`${name}: signed in with ${who.ada} ADA${index % 2 ? ", signing like Lace" : ""}`, () => door.callTx[answer.circuit](who.hash, who.ada, ticket));
    const booth = await as({ ticket: { secret: who.secret, ada: who.ada }, choice: CHOICES.indexOf(who.choice), locks: randomLocks() });
    await step(`${name}: voted`, () => booth.callTx.vote());
    if (index === 0) await refuse("voting twice is refused", () => booth.callTx.vote(), /already voted/);
  }

  const wait = ends * 1000 - Date.now();
  if (wait > 0) console.log(`Voting closes in ${Math.ceil(wait / 1000)} s.`);
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, wait) + 30_000));
  for (const [marker] of (await read()).ballots) await step("a sealed ballot was added to the sum", () => anyone.callTx.addBallot(marker));
  for (const slot of [0, 2]) await step(`keeper ${slot + 1} opened the totals`, async () => (await as({ keeperSecret: keepers[slot] })).callTx.openTotal(BigInt(slot)));
  const { totals, keepers: used } = readTotals(await read());
  for (const choice of CHOICES) assert.equal(totals[choice], VOTERS.reduce((sum, [ada, picked]) => sum + (picked === choice ? ada : 0n), 0n));
  await refuse("a wrong result is refused", () => anyone.callTx.publish({ ...totals, yes: totals.yes + 1n }, ...used), /not the totals/);
  await step(`result published: ${totals.yes} yes, ${totals.no} no, ${totals.abstain} abstain`, () => anyone.callTx.publish(totals, ...used));
  assert.deepEqual((await read()).result, { is_some: true, value: totals });
  return address;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await run(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
