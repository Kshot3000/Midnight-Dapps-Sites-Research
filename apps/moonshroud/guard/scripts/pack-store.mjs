// Packs dist/ for the Chrome Web Store, using the system's zip command.
//
//   node scripts/pack-store.mjs out.zip             later uploads
//   node scripts/pack-store.mjs out.zip --key k.pem the very first upload only
//
// The store refuses a manifest with "key". It takes the ID from the first
// upload, from a private key named key.pem when there is one. The ID must sort
// before the wallets' IDs (see README), so check it before submitting.
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createHash, createPublicKey } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [out, flag, keyFile] = process.argv.slice(2);
if (!out || (flag && (flag !== "--key" || !keyFile))) throw new Error("usage: pack-store.mjs out.zip [--key key.pem]");
const work = await mkdtemp(join(tmpdir(), "moonshroud-store-"));
await cp(fileURLToPath(new URL("../dist", import.meta.url)), work, { recursive: true });
const { key, ...manifest } = JSON.parse(await readFile(join(work, "manifest.json"), "utf8"));
await writeFile(join(work, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
if (keyFile) {
  const pem = await readFile(keyFile, "utf8");
  const der = createPublicKey(pem).export({ type: "spki", format: "der" });
  if (der.toString("base64") !== key) throw new Error("this private key does not match the manifest's key");
  await writeFile(join(work, "key.pem"), pem, { mode: 0o600 });
}
await rm(resolve(out), { force: true });
execFileSync("zip", ["-qrX", resolve(out), "."], { cwd: work });
await rm(work, { recursive: true, force: true });
const id = [...createHash("sha256").update(Buffer.from(key, "base64")).digest("hex").slice(0, 32)].map((c) => "abcdefghijklmnop"[parseInt(c, 16)]).join("");
console.log(`Packed ${manifest.version}${keyFile ? ` with the ID key. Expected ID: ${id}` : ""}`);
