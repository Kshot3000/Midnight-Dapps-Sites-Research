#!/usr/bin/env node
import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { BuildError, readBuild } from "./src/build.mjs";
import { ChainError, INDEXERS, decodeState, fetchState, parseHex } from "./src/chain.mjs";
import { STATUS_TEXT, checkUpgrade, headline, upgradeCode } from "./src/check.mjs";

const HELP = `Does a recompiled Midnight contract need new verifier keys on chain?

  node cli.mjs --new <folder> [--old <folder>] [--address <hex> | --state <file>]

  --new      Output folder of compact compile for the new build
  --old      Output folder of the build that was deployed. Without it, the
             stored data cannot be compared
  --address  Contract address to look up
  --network  preview (default). Other networks need --indexer
  --indexer  GraphQL address of an indexer
  --state    File with the contract state in hexadecimal, instead of a lookup
  --code     Also print the Midnight.js code for the steps
  --json     Print the full result as JSON

Set INDEXER_HEADERS to a JSON object to send extra request headers, such as a
provider token. Nothing is signed or submitted.

Exit codes: 0 no key changes, 1 key changes needed, 2 do not upgrade in place,
3 not certain because keys or the deployed build are missing, 4 the check could not run.`;

const EXIT = { none: 0, update: 1, locked: 2, layout: 2, unchecked: 3, unsure: 3 };

async function folder(path) {
  const info = await stat(path).catch(() => null);
  if (!info) throw new BuildError(`${path} does not exist.`);
  const paths = info.isDirectory()
    ? (await readdir(path, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
    : [path];
  return readBuild(paths.map((file) => ({ path: info.isDirectory() ? relative(path, file) : file, bytes: async () => new Uint8Array(await readFile(file)) })));
}

async function main() {
  const { values } = parseArgs({ options: {
    new: { type: "string" }, old: { type: "string" }, address: { type: "string" }, state: { type: "string" },
    network: { type: "string", default: "preview" }, indexer: { type: "string" },
    code: { type: "boolean" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" },
  } });
  if (values.help) return console.log(HELP), 0;
  if (!values.new) throw new BuildError("Give the new build with --new. Use --help for all options.");
  if (!values.old && !values.address && !values.state) throw new BuildError("Give the deployed build with --old, the contract with --address, or both.");
  if (values.address && values.state) throw new ChainError("Use --address or --state, not both.");

  const next = await folder(values.new);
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
