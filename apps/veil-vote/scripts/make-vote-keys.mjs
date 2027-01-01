// Makes the proving files a browser needs to hold a real vote, and puts them
// next to the page. Run after either compile. It uses the zkir-v3 program that
// comes with compactc.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const params = process.env.MIDNIGHT_PARAMS ?? `${homedir()}/.cache/midnight/zk-params`;
// COMPACTC_036 is for a machine whose compactc on the PATH is another version.
const compactc = process.env.COMPACTC_036 ?? execFileSync("sh", ["-c", "command -v compactc"], { encoding: "utf8" }).trim();
await mkdir(at("../public/keys"), { recursive: true });
const sizes = new Set();
const work = await mkdtemp(join(tmpdir(), "veil-vote-keys-"));
try {
  for (const circuit of ["join", "vote", "release"]) {
    await copyFile(at(`../managed/group-vote/zkir/${circuit}.zkir`), join(work, `${circuit}.zkir`));
    const { status, stderr } = spawnSync(join(dirname(compactc), "zkir-v3"), ["compile", `${circuit}.zkir`, `${circuit}.prover`, `${circuit}.verifier`], { cwd: work, encoding: "utf8" });
    console.log(stderr.trim());
    if (status) throw new Error(`No keys for ${circuit}.`);
    sizes.add(Number(/k=(\d+)/.exec(stderr)[1]));
    // The page unpacks it. It isn't named .gz because some servers unpack those themselves.
    await writeFile(at(`../public/keys/${circuit}.prover.packed`), gzipSync(await readFile(join(work, `${circuit}.prover`)), { level: 9 }));
    for (const kind of ["verifier", "bzkir"]) await copyFile(join(work, `${circuit}.${kind}`), at(`../public/keys/${circuit}.${kind}`));
  }
} finally { await rm(work, { recursive: true }); }
// Midnight's public parameters for each size.
for (const size of sizes) await copyFile(join(params, `bls_midnight_2p${size}`), at(`../public/keys/params-${size}`));
