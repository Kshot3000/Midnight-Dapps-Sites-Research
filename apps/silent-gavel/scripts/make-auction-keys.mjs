// Makes the proving files a browser needs to hold an auction, and puts them next
// to the page. Run after either compile. It uses the zkir-v3 program that comes
// with compactc. The two circuits for shielded coins are Midnight's own, so
// their files come from Midnight, and are checked against the ledger's hashes.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const params = process.env.MIDNIGHT_PARAMS ?? `${homedir()}/.cache/midnight/zk-params`;
// COMPACTC_036 is for a machine whose compactc on the PATH is another version.
const compactc = process.env.COMPACTC_036 ?? execFileSync("sh", ["-c", "command -v compactc"], { encoding: "utf8" }).trim();
// It isn't named .gz because some servers unpack those themselves. The page unpacks it.
const pack = (name, bytes) => writeFile(at(`../public/keys/${name}.prover.packed`), gzipSync(bytes, { level: 9 }));
await mkdir(at("../public/keys"), { recursive: true });

const sizes = new Set();
const work = await mkdtemp(join(tmpdir(), "silent-gavel-keys-"));
try {
  for (const [contract, circuits] of Object.entries({
    "funded-auction": ["placeBid", "openBid", "close", "abandon", "collect"],
    "test-dollars": ["take"],
  })) for (const circuit of circuits) {
    await copyFile(at(`../managed/${contract}/zkir/${circuit}.zkir`), join(work, `${circuit}.zkir`));
    const { status, stderr } = spawnSync(join(dirname(compactc), "zkir-v3"), ["compile", `${circuit}.zkir`, `${circuit}.prover`, `${circuit}.verifier`], { cwd: work, encoding: "utf8" });
    console.log(stderr.trim());
    if (status) throw new Error(`No keys for ${circuit}.`);
    sizes.add(Number(/k=(\d+)/.exec(stderr)[1]));
    await pack(circuit, await readFile(join(work, `${circuit}.prover`)));
    for (const kind of ["verifier", "bzkir"]) await copyFile(join(work, `${circuit}.${kind}`), at(`../public/keys/${circuit}.${kind}`));
  }
} finally { await rm(work, { recursive: true }); }

// From the ledger's own list for generation 10, which Preview runs.
for (const [name, hash] of Object.entries({
  "spend.prover": "19d234b5c68b7212ad6b0ec9334a95594748154128f3704eb576bcc843cc5c45",
  "spend.verifier": "544554effd7ae9fb9063be52a9ec2a986756301071fcd97bb4598fb45a335658",
  "spend.bzkir": "7cb5bbcf67cb212a3336fb439a77e8f32f0aa8a56185c8e1247d6cbfc7300205",
  "output.prover": "d992b04f13c3fd432f55fb8bfe6466d87bc181f1a2acf233ec228030bbdd4ed8",
  "output.verifier": "72e8074856f2f5c504ade25a86a2b8902c64aeb9497c4c8e6b26dea842a0ab08",
  "output.bzkir": "91dc8b401dd8385e8d29eaac018c70b578505f48c7952452ef319bc397fa1f1b",
})) {
  const response = await fetch(`https://srs.midnight.network/zswap/10/${name}`);
  if (!response.ok) throw new Error(`Midnight answered ${response.status} for ${name}.`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== hash) throw new Error(`${name} is not the file the ledger expects.`);
  if (name.endsWith(".prover")) await pack(`coin-${name.slice(0, -7)}`, bytes);
  else await writeFile(at(`../public/keys/coin-${name}`), bytes);
}
// Midnight's public parameters for each size. A new coin needs 2^14, and spending one 2^15.
// The compiler fetches the sizes that our own circuits need. Spending is Midnight's circuit, so this fetches that one.
const SPENDING = { size: 15, hash: "724c7c3d779148bb113c7ee9c034b2f27db16e6bdf315fde90105a9bad00b1de" };
for (const size of new Set([...sizes, 14, SPENDING.size])) {
  const file = `bls_midnight_2p${size}`;
  if (size === SPENDING.size && !existsSync(join(params, file))) {
    const response = await fetch(`https://srs.midnight.network/${file}`);
    if (!response.ok) throw new Error(`Midnight answered ${response.status} for ${file}.`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== SPENDING.hash) throw new Error(`${file} is not the file it should be.`);
    await writeFile(at(`../public/keys/params-${size}`), bytes);
  } else await copyFile(join(params, file), at(`../public/keys/params-${size}`));
}
