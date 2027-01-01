// The vote that is open to everyone on the page: opens it, signs practice
// wallets in so visitors have tickets to vote with, and counts it at the end.
//
//   node standing.mjs open 2027-01-31T20:00:00Z   deploy, get the keepers ready, write ../data/standing-vote.json
//   node standing.mjs sign-in 5                   sign five more practice wallets in
//   node standing.mjs count                       after voting ends: add up, open with two keepers, publish
//
// The keepers' keys and the practice wallets' signing keys go to the file named
// by VEILVOTE_SECRETS. Keep it outside this repository. Whoever holds two keepers'
// keys can open single ballots, so a real vote would give each to someone else.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { TESTNET, keyHash, readWalletAnswer, signInText, stakeAddress } from "../src/cardano.mjs";
import { ticketFor, witnesses } from "../src/contract.mjs";
import { questionId } from "../src/question.mjs";
import { buildSnapshot } from "../src/snapshot.mjs";
import { publicKeyOf, randomScalar, readTotals } from "../src/tally.mjs";
import { ticketSecret } from "../src/tickets.mjs";
import { walletSign } from "../tests/helpers.mjs";
import { environment, openWallet, providersFor } from "./network.mjs";
import { Contract, ledger } from "./managed/veil-vote-cardano/contract/index.js";

const build = fileURLToPath(new URL("./managed/veil-vote-cardano", import.meta.url));
const QUESTION = "Practice vote: should Cardano’s big spending votes be secret ballots?";
// Every amount is held by many wallets, so an amount doesn't point to one of them.
const AMOUNTS = [500n, 1_200n, 2_500n, 8_000n, 15_000n, 40_000n, 75_000n, 120_000n];
const random = () => crypto.getRandomValues(new Uint8Array(32));
const publicFile = process.env.VEILVOTE_VOTE_FILE ?? fileURLToPath(new URL("../data/standing-vote.json", import.meta.url));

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

function secretsFile() {
  if (!process.env.VEILVOTE_SECRETS) throw new Error("Set VEILVOTE_SECRETS to a file outside this repository.");
  return process.env.VEILVOTE_SECRETS;
}
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const writeJson = (file, value) => writeFile(file, `${JSON.stringify(value, null, 1)}\n`);

async function timed(text, work) {
  const started = Date.now();
  const result = await work();
  console.log(`✓ ${text} (${Math.round((Date.now() - started) / 1000)} s)`);
  return result;
}

function tools(provider) {
  const providers = providersFor(provider, build, `veil-vote-standing-${Date.now()}`);
  const compiledContract = CompiledContract.make("VeilVoteCardano", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(build));
  let states = 0;
  return {
    providers, compiledContract,
    as: (contractAddress, initialPrivateState) => findDeployedContract(providers, { compiledContract, contractAddress, privateStateId: `state-${states++}`, initialPrivateState }),
    read: async (address) => ledger((await providers.publicDataProvider.queryContractState(address)).contractState.deserialize({ v9: ContractState }).data),
  };
}

async function listFor(practice) {
  const { accounts } = await readJson(new URL("../data/preprod-333.json", import.meta.url));
  return buildSnapshot([...accounts.map(([hash, ada]) => ({ hash: hexToBytes(hash), ada: BigInt(ada) })), ...practice]);
}
const peopleOf = ({ walletKeys }, { practiceVoters }) => walletKeys.map((key, index) => {
  const secretKey = hexToBytes(key);
  return { secretKey, hash: keyHash(ed25519.getPublicKey(secretKey)), tag: TESTNET, ada: BigInt(practiceVoters[index][1]) };
});

export async function open({ provider }, { ends, wallets = 400 }) {
  const { providers, compiledContract, as } = tools(provider);
  const walletKeys = Array.from({ length: wallets }, random);
  const people = walletKeys.map((key, index) => ({ hash: keyHash(ed25519.getPublicKey(key)), ada: AMOUNTS[index % AMOUNTS.length] }));
  const keepers = [randomScalar(), randomScalar(), randomScalar()];
  const { root } = await listFor(people);
  const deployed = await timed("deployed", () => deployContract(providers, {
    compiledContract, privateStateId: "deployer", initialPrivateState: {}, args: [questionId(QUESTION), root, BigInt(TESTNET), BigInt(ends), keepers.map(publicKeyOf)],
  }));
  const address = deployed.deployTxData.public.contractAddress;
  await writeJson(secretsFile(), { address, keepers: keepers.map(String), walletKeys: walletKeys.map((key) => bytesToHex(key)) });
  await writeJson(publicFile, {
    network: environment.networkId, address, question: QUESTION, opened: new Date().toISOString(), ends: new Date(ends * 1000).toISOString(),
    ticketSeed: bytesToHex(random()), practiceVoters: people.map(({ hash, ada }) => [stakeAddress(hash, TESTNET), String(ada)]),
  });
  for (const [slot, keeperSecret] of keepers.entries()) await timed(`keeper ${slot + 1} is ready`, async () => (await as(address, { keeperSecret })).callTx.keeperReady(BigInt(slot)));
  console.log(address);
  return address;
}

export async function signIn({ provider }, howMany) {
  const secrets = await readJson(secretsFile()), vote = await readJson(publicFile);
  assert.equal(secrets.address, vote.address, "The secrets belong to another vote.");
  const { as, read } = tools(provider);
  const people = peopleOf(secrets, vote);
  const snapshot = await listFor(people);
  const anyone = await as(vote.address, {});
  const offset = (await readJson(new URL("../data/preprod-333.json", import.meta.url))).accounts.length;
  let done = 0;
  for (const [index, who] of people.entries()) {
    if (done >= howMany) break;
    const state = await read(vote.address);
    if (state.signedIn.member(who.hash)) continue;
    const ticket = ticketFor(ticketSecret(vote.ticketSeed, index));
    const text = signInText(vote.address, ticket);
    const answer = readWalletAnswer(walletSign(who.secretKey, Uint8Array.of(who.tag, ...who.hash), text, { lace: index % 2 === 1 }), who, text);
    if (!state.stakeKeys.member(who.hash)) {
      await freshProofServer();
      await timed(`practice wallet ${index + 1} proved its key`, () => anyone.callTx.proveKey(answer.key, who.hash));
    }
    await freshProofServer();
    const door = await as(vote.address, { signature: answer.signature, snapshotPath: snapshot.path(offset + index) });
    await timed(`practice wallet ${index + 1} signed in with ${who.ada} ADA`, () => door.callTx[answer.circuit](who.hash, who.ada, ticket));
    done++;
  }
  return done;
}

export async function count({ provider }) {
  const secrets = await readJson(secretsFile()), vote = await readJson(publicFile);
  assert.equal(secrets.address, vote.address, "The secrets belong to another vote.");
  assert.ok(Date.now() > Date.parse(vote.ends), `Voting is open until ${vote.ends}.`);
  const { as, read } = tools(provider);
  const anyone = await as(vote.address, {});
  let state = await read(vote.address);
  for (const [marker] of state.ballots) if (!state.added.member(marker)) await timed("a sealed ballot was added to the sum", () => anyone.callTx.addBallot(marker));
  await freshProofServer();
  for (const slot of [0, 2]) {
    if (state.opened.member(BigInt(slot))) continue;
    await timed(`keeper ${slot + 1} opened the totals`, async () => (await as(vote.address, { keeperSecret: BigInt(secrets.keepers[slot]) })).callTx.openTotal(BigInt(slot)));
  }
  state = await read(vote.address);
  const { totals, keepers } = readTotals(state);
  if (!state.result.is_some) await timed(`result published: ${totals.yes} yes, ${totals.no} no, ${totals.abstain} abstain`, () => anyone.callTx.publish(totals, ...keepers));
  return totals;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [job, argument] = process.argv.slice(2);
  const jobs = {
    open: (wallet) => open(wallet, { ends: Math.floor(Date.parse(argument) / 1000) }),
    "sign-in": (wallet) => signIn(wallet, Number(argument ?? 1)),
    count,
  };
  if (!jobs[job]) throw new Error("Use open <end date>, sign-in <how many> or count.");
  const wallet = await openWallet();
  await jobs[job](wallet);
  await wallet.provider.stop();
  process.exit(0);
}
