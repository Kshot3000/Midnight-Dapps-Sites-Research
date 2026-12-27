#!/usr/bin/env node
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { BuildError, readBuild } from "./src/build.mjs";
import { ChainError, INDEXERS, cleanAddress, decodeState, fetchState, parseHex } from "./src/chain.mjs";
import { STATUS_TEXT, checkControl, checkUpgrade, headline, historyText, upgradeCode } from "./src/check.mjs";
import { compareLooks, readLook, takeLook } from "./src/watch.mjs";

const HELP = `Does a recompiled Midnight contract need new verifier keys on chain?

  node cli.mjs --new <folder> [--old <folder>] [--address <hex> | --state <file>]
  node cli.mjs --who (--address <hex> | --state <file>) [--save <file>] [--since <file>]

  --new      Output folder of compact compile for the new build
  --old      Output folder of the build that was deployed. Without it, the
             stored data cannot be compared
  --address  Contract address to look up
  --network  preview (default). Other networks need --indexer
  --indexer  GraphQL address of an indexer
  --state    File with the contract state in hexadecimal, instead of a lookup
  --who      Only show who can change the contract. Needs no build
  --save     With --who: write how the contract looks now to a file
  --since    With --who: say what changed since a file written by --save
  --code     Also print the Midnight.js code for the steps
  --json     Print the full result as JSON

Set INDEXER_HEADERS to a JSON object to send extra request headers, such as a
provider token. Nothing is signed or submitted.

Exit codes: 0 no key changes, 1 key changes needed, 2 do not upgrade in place,
3 not certain because keys or the deployed build are missing, 4 the check could not run.
--who exits 0 whenever it could read the contract, whatever the answer.
With --since it exits 1 if the contract changed or is not the one you saved.`;

const EXIT = { none: 0, update: 1, locked: 2, layout: 2, unchecked: 3, unsure: 3 };

async function folder(path) {
  const info = await stat(path).catch(() => null);
  if (!info) throw new BuildError(`${path} does not exist.`);
  const paths = info.isDirectory()
    ? (await readdir(path, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
    : [path];
  return readBuild(paths.map((file) => ({ path: info.isDirectory() ? relative(path, file) : file, bytes: async () => new Uint8Array(await readFile(file)) })));
}

async function savedLook(path) {
  let text;
  try { text = await readFile(path, "utf8"); } catch { throw new ChainError(`${path} could not be read. Write it first with --who --save.`); }
  try { return readLook(JSON.parse(text)); } catch (cause) { throw new ChainError(`${path} was not written by --save, or it is damaged.`, { cause }); }
}

async function main() {
  const { values } = parseArgs({ options: {
    new: { type: "string" }, old: { type: "string" }, address: { type: "string" }, state: { type: "string" },
    network: { type: "string", default: "preview" }, indexer: { type: "string" },
    code: { type: "boolean" }, who: { type: "boolean" }, save: { type: "string" }, since: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" },
  } });
  if (values.help) return console.log(HELP), 0;
  if (values.who) {
    if (values.new || values.old || values.code) throw new BuildError("--who looks only at the contract on chain. Leave out --new, --old and --code.");
    if (!values.address && !values.state) throw new ChainError("Give the contract with --address or --state.");
  } else if (values.save || values.since) throw new ChainError("--save and --since work only with --who.");
  else if (!values.new) throw new BuildError("Give the new build with --new. Use --help for all options.");
  if (!values.who && !values.old && !values.address && !values.state) throw new BuildError("Give the deployed build with --old, the contract with --address, or both.");
  if (values.address && values.state) throw new ChainError("Use --address or --state, not both.");

  const before = values.since ? await savedLook(values.since) : null;
  const address = values.address ? cleanAddress(values.address) : null;
  if (before?.address && address && before.address !== address) throw new ChainError(`${values.since} was saved for another contract, ${before.address}.`);

  const next = values.who ? null : await folder(values.new);
  const previous = values.old ? await folder(values.old) : null;
  let chain = null;
  if (values.address || values.state) {
    let bytes;
    if (values.state) bytes = parseHex(await readFile(values.state, "utf8"));
    else {
      const url = values.indexer ?? INDEXERS[values.network];
      if (!url) throw new ChainError(`There is no public indexer for "${values.network}". Give one with --indexer.`);
      let headers = {};
      if (process.env.INDEXER_HEADERS) {
        try { headers = JSON.parse(process.env.INDEXER_HEADERS); } catch { throw new ChainError("INDEXER_HEADERS is not valid JSON."); }
      }
      ({ bytes } = await fetchState({ url, address: values.address, headers }));
    }
    chain = await decodeState(await import("@midnightntwrk/onchain-runtime-v4"), bytes);
  }

  if (values.who) {
    const result = checkControl(chain);
    const look = takeLook(chain, { address: address ?? before?.address ?? null });
    const since = before && compareLooks(before, look, before.savedAt.slice(0, 10));
    const code = since && since.outcome !== "same" ? 1 : 0;
    // Keep the saved look when this turns out to be some other contract.
    const saving = values.save && since?.outcome !== "other";
    if (saving) {
      await writeFile(values.save, `${JSON.stringify(look, null, 2)}\n`)
        .catch((cause) => { throw new ChainError(`${values.save} could not be written.`, { cause }); });
    }
    if (values.save && !saving) console.error(`${values.save} was not written, because this is not the contract you saved.`);
    if (values.json) return console.log(JSON.stringify(since ? { ...result, since } : result, null, 2)), code;
    if (since) console.log(`${since.title}\n${since.text}\n${since.changes.map((change) => `  - ${change}\n`).join("")}`);
    const { committee, text, counter } = result.authority;
    console.log(`${result.title}\n${result.text}\n\nWho can change it: ${text}`);
    for (const { tag, value } of committee) console.log(`  ${tag} ${value}`);
    console.log(`${historyText(counter)}\n\nWhat people can call now: ${result.circuits.join(", ") || "nothing"}`);
    console.log(`\nNotes\n${result.notes.map((note) => `  - ${note}`).join("\n")}`);
    if (saving) console.log(`\nSaved to ${values.save}. Compare later with --since ${values.save}`);
    return code;
  }

  const result = checkUpgrade({ next, previous, chain });
  if (values.json) console.log(JSON.stringify({ ...result, headline: headline(result) }, null, 2));
  else {
    const { title, text } = headline(result);
    console.log(`${title}\n${text}\n`);
    const width = Math.max(7, ...result.circuits.map(({ name }) => name.length));
    for (const { name, status } of result.circuits) console.log(`  ${name.padEnd(width)}  ${STATUS_TEXT[status]}`);
    if (result.authority) console.log(`\nWho can change it: ${result.authority.text}`);
    if (result.notes.length) console.log(`\nNotes\n${result.notes.map((note) => `  - ${note}`).join("\n")}`);
    const code = values.code && upgradeCode(result, values.address);
    if (code) console.log(`\n${code}`);
  }
  // "Probably fine" must not pass a build pipeline.
  return result.verdict === "none" && !result.exact ? EXIT.unsure : EXIT[result.verdict];
}

try {
  process.exitCode = await main();
} catch (error) {
  const expected = error instanceof BuildError || error instanceof ChainError || error.code?.startsWith("ERR_PARSE_ARGS");
  console.error(expected ? error.message : error);
  process.exitCode = 4;
}
