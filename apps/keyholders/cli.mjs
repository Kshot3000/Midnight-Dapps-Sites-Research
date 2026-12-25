#!/usr/bin/env node
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";
import { BuildError, readBuild } from "../upgrade-check/src/build.mjs";
import { ChainError, INDEXERS, fetchState } from "../upgrade-check/src/chain.mjs";
import { readContract } from "./src/contract.mjs";
import { KeyholdersError, toHex } from "./src/hex.mjs";
import { createKey, importKey, lockKey, unlockKey } from "./src/keys.mjs";
import { buildTransaction, createProposal, formatProposal, mergeProposals, parseProposal, parsePublicKey, proposalCode, signProposal } from "./src/proposal.mjs";
import { describeControl, reviewProposal, shortKey } from "./src/review.mjs";
import { TESTNETS } from "./src/wallet.mjs";

const HELP = `Share control of a Midnight contract. Test networks only.

  node cli.mjs new-key <key file>                  make a key and save it encrypted
  node cli.mjs import-key <key file>               save the signing key Midnight.js made
  node cli.mjs show --address <contract>           who controls a contract
  node cli.mjs propose <proposal> --address <contract> [changes]
  node cli.mjs review <proposal> [--build <folder>]
  node cli.mjs sign <proposal> --key <key file> [--build <folder>]
  node cli.mjs join <proposal> <other copies...>   put everyone's signatures in the first file
  node cli.mjs transaction <proposal> <output>     write the transaction for a wallet, in hexadecimal

Changes for propose (one or more):
  --build <folder>     output of compact compile. Changed keys are replaced
  --remove <circuit>   switch off a circuit
  --holder <key>       public key of a keyholder. Repeat for each one
  --needed <number>    how many of them must sign

  --network  preview (default), preprod or undeployed
  --indexer  GraphQL address. Needed for every network except preview
  --yes      sign without asking

Passphrases and imported keys are asked for, never taken as arguments. For
scripts, set KEYHOLDERS_PASSPHRASE and KEYHOLDERS_IMPORT. INDEXER_HEADERS can
hold a JSON object of extra request headers.`;

async function ask(question, { secret = false, env } = {}) {
  if (env && process.env[env]) return process.env[env];
  if (!process.stdin.isTTY) throw new KeyholdersError(env ? `Set ${env} when there is no terminal to ask in.` : "There is no terminal to ask in. Add --yes once you have read the review.");
  let hide = false;
  const output = new Writable({ write(chunk, encoding, next) { if (!hide) process.stdout.write(chunk, encoding); next(); } });
  const terminal = createInterface({ input: process.stdin, output, terminal: true });
  const answer = terminal.question(question);
  hide = secret;
  try { return await answer; } finally { terminal.close(); if (secret) console.log(); }
}

async function build(path) {
  const entries = (await readdir(path, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  const files = entries.map((entry) => {
    const file = join(entry.parentPath, entry.name);
    return { path: relative(path, file), bytes: async () => new Uint8Array(await readFile(file)) };
  });
  const keys = {};
  for (const file of files) {
    const name = file.path.replaceAll("\\", "/").match(/^keys\/(.+)\.verifier$/)?.[1];
    if (name) keys[name] = await file.bytes();
  }
  const read = await readBuild(files);
  if (!Object.keys(keys).length) throw new KeyholdersError("That build has no verifier keys. Compile it without --skip-zk.");
  return { read, keys };
}

async function lookUp({ network, address, indexer }) {
  if (!TESTNETS.includes(network)) throw new KeyholdersError("Keyholders works on test networks only: preview, preprod or undeployed.");
  const url = indexer ?? INDEXERS[network];
  if (!url) throw new KeyholdersError(`There is no public indexer for ${network}. Give one with --indexer.`);
  let headers = {};
  if (process.env.INDEXER_HEADERS) {
    try { headers = JSON.parse(process.env.INDEXER_HEADERS); } catch { throw new KeyholdersError("INDEXER_HEADERS is not valid JSON."); }
  }
  return readContract((await fetchState({ url, address, headers })).bytes);
}

const load = async (path) => parseProposal(await readFile(path, "utf8"));
const bullets = (title, lines) => lines.length && console.log(`\n${title}\n${lines.map((line) => `  - ${line}`).join("\n")}`);

async function printReview(proposal, contract, options = {}) {
  const review = await reviewProposal({ proposal, contract, ...options });
  console.log(`Contract ${proposal.address} on ${proposal.network}\nCheck code: ${await proposalCode(proposal)}`);
  for (const { title, lines } of review.changes) bullets(title, lines);
  bullets("The chain would refuse this", review.problems);
  bullets("Think about this first", review.warnings);
  console.log(`\nSigned: ${review.have} of the ${review.need} needed`);
  for (const { key, signed, you } of review.holders) console.log(`  ${signed ? "✓" : "·"} ${shortKey(key)}${you ? " (you)" : ""}`);
  return review;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    address: { type: "string" }, network: { type: "string", default: "preview" }, indexer: { type: "string" },
    build: { type: "string" }, remove: { type: "string", multiple: true }, holder: { type: "string", multiple: true }, needed: { type: "string" },
    key: { type: "string" }, yes: { type: "boolean" }, help: { type: "boolean", short: "h" },
  } });
  const [command, path, ...rest] = positionals;
  if (values.help || !command) return console.log(HELP);
  if (command !== "show" && !path) throw new KeyholdersError(`Name a file: node cli.mjs ${command} <file>`);
  const contractOf = ({ network, address }) => lookUp({ network, address, indexer: values.indexer });

  switch (command) {
    case "new-key":
    case "import-key": {
      const key = command === "new-key" ? createKey() : importKey(await ask("Signing key: ", { secret: true, env: "KEYHOLDERS_IMPORT" }));
      const passphrase = await ask("New passphrase: ", { secret: true, env: "KEYHOLDERS_PASSPHRASE" });
      if (passphrase !== await ask("Repeat it: ", { secret: true, env: "KEYHOLDERS_PASSPHRASE" })) throw new KeyholdersError("The passphrases differ.");
      await writeFile(path, await lockKey(key, passphrase), { flag: "wx", mode: 0o600 });
      return console.log(`Saved ${path}. Keep a copy: nobody can recover it or its passphrase.\nYour public key, for the others:\n${key.publicKey.tag}:${key.publicKey.value}`);
    }
    case "show": {
      if (!values.address) throw new KeyholdersError("Give the contract with --address.");
      const contract = await lookUp(values);
      console.log(`${describeControl(contract)}\nChanged ${contract.counter} time${contract.counter === 1 ? "" : "s"} since it was deployed.`);
      bullets("Keyholders", contract.committee.map(({ tag, value }) => `${tag}:${value}`));
      return bullets("Circuits", Object.keys(contract.circuits));
    }
    case "propose": {
      if (!values.address) throw new KeyholdersError("Give the contract with --address.");
      if (Boolean(values.holder) !== Boolean(values.needed)) throw new KeyholdersError("Give --holder and --needed together.");
      if (values.needed && !/^[1-9]\d{0,2}$/.test(values.needed)) throw new KeyholdersError("--needed must be a whole number, 1 or more.");
      const contract = await lookUp(values);
      const keys = values.build ? (await build(values.build)).keys : {};
      const authority = values.holder ? { committee: values.holder.map(parsePublicKey), threshold: Number(values.needed) } : null;
      const proposal = await createProposal({ network: values.network, address: values.address, contract, keys, remove: values.remove, authority });
      await writeFile(path, formatProposal(proposal), { flag: "wx" });
      await printReview(proposal, contract);
      return console.log(`\nSaved ${path}. Send it to the other keyholders.`);
    }
    case "review": {
      const proposal = await load(path);
      const own = values.build ? (await build(values.build)).read : null;
      const review = await printReview(proposal, await contractOf(proposal), { build: own });
      process.exitCode = review.problems.length ? 2 : 0;
      return;
    }
    case "sign": {
      if (!values.key) throw new KeyholdersError("Give your key file with --key.");
      const proposal = await load(path);
      const contract = await contractOf(proposal);
      const keyFile = await readFile(values.key, "utf8");
      const own = values.build ? (await build(values.build)).read : null;
      let you = null;
      try { you = JSON.parse(keyFile).publicKey; } catch { /* unlockKey reports it */ }
      const review = await printReview(proposal, contract, { build: own, you });
      if (review.problems.length) throw new KeyholdersError("Not signed, because the chain would refuse this.");
      if (!values.yes && !/^y(es)?$/i.test((await ask("\nSign this? (yes/no) ")).trim())) return console.log("Not signed.");
      const signed = signProposal(proposal, contract, await unlockKey(keyFile, await ask("Passphrase: ", { secret: true, env: "KEYHOLDERS_PASSPHRASE" })));
      await writeFile(path, formatProposal(signed));
      return console.log(`\nSigned. Send ${path} back.`);
    }
    case "join": {
      if (!rest.length) throw new KeyholdersError("Name at least two copies of the proposal.");
      const joined = mergeProposals(await load(path), ...await Promise.all(rest.map(load)));
      await writeFile(path, formatProposal(joined));
      return console.log(`${path} now holds ${joined.signatures.length} signature${joined.signatures.length === 1 ? "" : "s"}.`);
    }
    case "transaction": {
      if (!rest[0]) throw new KeyholdersError("Name the output file too.");
      const proposal = await load(path);
      const contract = await contractOf(proposal);
      const { problems } = await reviewProposal({ proposal, contract });
      if (problems.length) throw new KeyholdersError(problems.join(" "));
      const transaction = await buildTransaction(proposal, contract, proposal.network);
      await writeFile(rest[0], toHex(transaction.serialize()));
      return console.log(`Saved ${rest[0]}. It is valid for 30 minutes. A wallet has to add the fee with balanceUnsealedTransaction, then submit it.`);
    }
    default: throw new KeyholdersError(`There is no "${command}" command. Use --help.`);
  }
}

try {
  await main();
} catch (error) {
  const expected = [KeyholdersError, BuildError, ChainError].some((kind) => error instanceof kind) || error.code?.startsWith("ERR_PARSE_ARGS") || ["ENOENT", "EEXIST", "ENOTDIR"].includes(error.code);
  console.error(error.code === "EEXIST" ? `${error.path} already exists. Choose another name.` : expected ? error.message : error);
  process.exitCode = 1;
}
