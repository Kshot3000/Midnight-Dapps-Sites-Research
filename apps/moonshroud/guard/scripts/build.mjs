// Builds the installable extension into dist/. The sources need no bundler;
// this only adds a browser-loadable copy of Midnight's
// ledger library, taken from the pinned npm package.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const ledger = join(root, "node_modules/@midnightntwrk/ledger-v9");
const vendor = join(dist, "vendor/ledger");

await rm(dist, { recursive: true, force: true });
await cp(join(root, "src"), dist, { recursive: true });
await mkdir(vendor, { recursive: true });
const outfit = join(root, "node_modules/@fontsource-variable/outfit");
await mkdir(join(dist, "fonts"), { recursive: true });
await cp(join(outfit, "files/outfit-latin-wght-normal.woff2"), join(dist, "fonts/outfit.woff2"));
await cp(join(outfit, "LICENSE"), join(dist, "fonts/LICENSE"));

await cp(join(ledger, "midnight_ledger_wasm_v9_bg.js"), join(vendor, "ledger.js"));
await cp(join(ledger, "midnight_ledger_wasm_v9_bg.wasm"), join(vendor, "ledger.wasm"));
const [bundle] = await readdir(join(ledger, "snippets"));
const names = (await readdir(join(ledger, "snippets", bundle))).filter((n) => n.endsWith(".js"));
await mkdir(join(vendor, "snippets"));
for (const name of names) {
  const code = await readFile(join(ledger, "snippets", bundle, name), "utf8");
  if (!code.includes("'#self'")) throw new Error(`${name} no longer imports #self; the ledger package layout changed`);
  await writeFile(join(vendor, "snippets", name), code.replace("'#self'", "'../ledger.js'"));
}
await writeFile(join(vendor, "index.js"), `import * as ledger from "./ledger.js";
${names.map((name, i) => `import * as s${i} from "./snippets/${name}";`).join("\n")}
const imports = {
  "./midnight_ledger_wasm_v9_bg.js": ledger,
${names.map((name, i) => `  "./snippets/${bundle}/${name}": s${i},`).join("\n")}
};
export async function load() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(new URL("./ledger.wasm", import.meta.url)), imports);
  ledger.__wbg_set_wasm(instance.exports);
  instance.exports.__wbindgen_start();
  return ledger;
}
`);

await cp(join(root, "../../../LICENSE"), join(dist, "LICENSE"));
await writeFile(join(dist, "THIRD-PARTY.txt"), "vendor/ledger is @midnightntwrk/ledger-v9 1.0.2, from https://github.com/midnightntwrk/midnight-ledger (Apache License 2.0).\nfonts/outfit.woff2 is Outfit, from @fontsource-variable/outfit 5.3.1 (SIL Open Font License 1.1, see fonts/LICENSE).\n");
console.log("Built dist/");
