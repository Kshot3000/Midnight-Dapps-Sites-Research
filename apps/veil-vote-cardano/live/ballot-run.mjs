// A whole ballot of the kind people start on the page, on the Preview testnet, with real
// proofs. It uses the page's own code for sending, checking and counting, and a test
// wallet of ours pays for everybody. Writes ballot-run-preview.json.
//   VEILVOTE_NETWORK=preview VEILVOTE_SEED_FILE=/path/to/seed.json node ballot-run.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { ecMulGenerator } from "@midnight-ntwrk/compact-runtime";
import { Transaction } from "@midnightntwrk/ledger-v9";
import { bytesToHex } from "@noble/hashes/utils.js";
import { readWalletAnswer, signInText, stakeAddress } from "../src/cardano.mjs";
import { INDEXERS, fromHex, readContract } from "../src/chain.mjs";
import { CHOICES } from "../src/choices.mjs";
import { practiceSign, practiceWallet } from "../src/made-up.mjs";
import { addVotes, buildRoll, placeOf, readBallot, termsId } from "../src/open-ballot.mjs";
import { ballotMarker, invitationHash, openContract, readOpenLedger, ticketFor } from "../src/open-contract.mjs";
import { openProver } from "../src/prover.mjs";
import { call, deploy, inspect } from "../src/send.mjs";
import { publicKeyOf, randomLocks, randomScalar } from "../src/tally.mjs";
import { walletSign } from "../tests/helpers.mjs";
import { nodeWorker } from "../tests/node-worker.mjs";

const NETWORK = "preview", MINUTES = 6;
const random = () => crypto.getRandomValues(new Uint8Array(32));
const sleep = (time) => new Promise((resolve) => setTimeout(resolve, time));
const now = () => Math.floor(Date.now() / 1000);
const read = (address) => readContract(NETWORK, address, { parse: readOpenLedger });

/** wallet.api: what Midnight's DApp Connector offers. */
export async function runBallot({ api: wallet }) {
  const prover = openProver({ start: nodeWorker, from: new URL("../public/keys/open/", import.meta.url).href });
  const steps = [], refused = [], checks = [];
  let last;
  const api = {
    balanceUnsealedTransaction: (...input) => wallet.balanceUnsealedTransaction(...input),
    submitTransaction: async (tx) => { last = Transaction.deserialize("signature", "proof", "binding", fromHex(tx)).transactionHash(); await wallet.submitTransaction(tx); },
  };
  async function blockOf(hash) {
    for (let tries = 0; tries < 20; tries++) {
      const response = await fetch(INDEXERS[NETWORK], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: "query ($hash: HexEncoded!) { transactions(offset: { hash: $hash }) { block { height } } }", variables: { hash } }) }).then((each) => each.json()).catch(() => undefined);
      const height = response?.data?.transactions?.[0]?.block?.height;
      if (height) return height;
      await sleep(3000);
    }
    throw new Error(`No block for ${hash}.`);
  }
  async function step(text, work) {
    const started = Date.now();
    await work();
    steps.push({ step: text, seconds: Math.round((Date.now() - started) / 1000), tx: last, block: await blockOf(last) });
    console.log(`✓ ${text} (${steps.at(-1).seconds} s, block ${steps.at(-1).block})`);
  }
  async function refuse(text, work, expected) {
    const before = last;
    await assert.rejects(work, expected);
    assert.equal(last, before, "Nothing may be sent for a refused step.");
    refused.push(text);
    console.log(`✓ refused: ${text}`);
  }
  const check = (text) => { console.log(`✓ ${text}`); checks.push(text); };

  const terms = { question: "Practice: should big spending votes be secret ballots?", list: "anyone", byAda: false, least: 0 };
  const keepers = [randomScalar(), randomScalar(), randomScalar()], invitations = [random(), random()];
  const signInEnds = now() + MINUTES * 60, votingEnds = signInEnds + MINUTES * 60;
  let address;
  await step("ballot started", async () => {
    await deploy({ api, network: NETWORK, contract: openContract, prover, args: [termsId(terms), BigInt(signInEnds), BigInt(votingEnds), invitations.map((each) => invitationHash(each)), publicKeyOf(keepers[0])], onAddress: (at) => { address = at; } });
    for (;;) { try { await inspect(await read(address), { contract: openContract, prover }); break; } catch (error) { if (!/no contract/.test(error.message)) throw error; await sleep(3000); } }
  });
  console.log(address);
  const send = (circuit, privateState, args, landed) => call({ api, network: NETWORK, contract: openContract, address, circuit, privateState, args, prover, read, landed: ({ ledger }) => landed(ledger) });
  const look = async () => {
    const record = await read(address), view = await readBallot(record.ledger, { address, terms, find: async () => undefined, now: Math.floor(record.block.timestamp / 1000) - 20 });
    return view;
  };
  const until = async (time) => { while (Math.floor((await read(address)).block.timestamp / 1000) < time + 21) await sleep(5000); };

  await refuse("a keeper with the wrong invitation", () => send("beKeeper", { invitation: random(), keeperSecret: keepers[1] }, [1n], () => false), /not this keeper's invitation/);
  for (const slot of [1, 2]) await step(`keeper ${slot + 1} took a key`, () => send("beKeeper", { invitation: invitations[slot - 1], keeperSecret: keepers[slot] }, [BigInt(slot)], ({ keepers: held }) => held.member(BigInt(slot))));

  const choices = ["yes", "no", "yes", "abstain"];
  const people = choices.map((choice, i) => ({ ...practiceWallet(), choice, lace: i % 2 === 1, ticket: BigInt(`0x${bytesToHex(random().slice(1))}`) }));
  // Every second one signs the way Lace does, with Emurgo's library.
  const posts = people.map((who) => {
    const text = signInText(address, ticketFor(who.ticket));
    return readWalletAnswer(who.lace ? walletSign(who.secretKey, Uint8Array.of(who.tag, ...who.hash), text, { lace: true }) : practiceSign(who, text), who, text).post;
  });
  const signedIn = (post) => ({ signIns }) => [...signIns].some(([, each]) => bytesToHex(each.key) === bytesToHex(post.key) && bytesToHex(each.ticket) === bytesToHex(post.ticket));
  for (const [i, post] of posts.entries()) await step(`voter ${i + 1} signed in: ${stakeAddress(people[i].hash, people[i].tag).slice(0, 20)}…`, () => send("signIn", {}, [post], signedIn(post)));
  const fake = { ...posts[0], ticket: ticketFor(1n) };
  await step("somebody posted a sign-in with a signature for another ticket", () => send("signIn", {}, [fake], signedIn(fake)));
  await refuse("a vote while people are signing in", () => send("vote", { ticketSecret: people[0].ticket, ticketWeight: 1n, rollPath: buildRoll([]).path(0), choice: 0, locks: randomLocks() }, [], () => false), /still signing in/);

  await until(signInEnds);
  const { voters, roll, refused: bad } = await look();
  assert.deepEqual([voters.length, bad], [4, 1]);
  check("four wallets are on the roll, and the sign-in with the wrong signature is not");
  const voteOf = (who, path = roll.path(placeOf(voters, who.ticket).index), weight = 1n) => ({ ticketSecret: who.ticket, ticketWeight: weight, rollPath: path, choice: CHOICES.indexOf(who.choice), locks: randomLocks() });
  for (const [i, who] of people.entries()) {
    const marker = ballotMarker(who.ticket);
    await step(`voter ${i + 1} voted`, () => send("vote", voteOf(who), [], ({ ballots }) => ballots.member(marker)));
  }
  await refuse("a second vote with the same ticket", () => send("vote", voteOf(people[0]), [], () => false), /already voted/);
  await step("somebody sent a vote worth 1,000,000 from a roll of their own", () => send("vote", voteOf({ ticket: 1n, choice: "no" }, buildRoll([]).path(0), 1_000_000n), [], ({ ballots }) => ballots.member(ballotMarker(1n))));
  assert.equal((await look()).ballots.length, 4);
  check("four votes count, and the one from another roll does not");
  const hints = async () => addVotes((await look()).ballots).map(({ hint }) => hint);
  await refuse("a keeper who opens the totals early", async () => send("openTotal", { keeperSecret: keepers[0] }, [0n, await hints()], () => false), /still open/);

  await until(votingEnds);
  await refuse("a keeper with a wrong key", async () => send("openTotal", { keeperSecret: randomScalar() }, [0n, await hints()], () => false), /not this keeper's key/);
  await step("keeper 1 opened something else than the sum", () => send("openTotal", { keeperSecret: keepers[0] }, [0n, [1n, 2n, 3n].map(ecMulGenerator)], ({ opened }) => opened.member(0n)));
  assert.equal((await look()).opened.size, 0);
  check("the part that keeper 1 opened wrongly is ignored");
  const sums = await hints();
  for (const slot of [0, 2]) await step(`keeper ${slot + 1} turned their key`, () => send("openTotal", { keeperSecret: keepers[slot] }, [BigInt(slot), sums], ({ opened }) => opened.member(BigInt(slot)) && opened.lookup(BigInt(slot)).hints[0].x === sums[0].x));
  const { stage, totals } = await look();
  assert.deepEqual([stage, totals], ["done", { yes: 2n, no: 1n, abstain: 1n }]);
  check("every browser reads 2 yes, 1 no and 1 abstain");

  const source = createHash("sha256").update(await readFile(new URL("../contract/open-ballot.compact", import.meta.url))).digest("hex");
  const record = { network: NETWORK, date: new Date().toISOString(), address, source, terms, totals: Object.fromEntries(Object.entries(totals).map(([choice, count]) => [choice, String(count)])), steps, refused, checks };
  await writeFile(new URL("./ballot-run-preview.json", import.meta.url), `${JSON.stringify(record, null, 1)}\n`);
  console.log(`${steps.length} transactions, ${refused.length} refusals. ${address}`);
  return record;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { openWallet } = await import("./network.mjs");
  const wallet = await openWallet();
  await runBallot(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
