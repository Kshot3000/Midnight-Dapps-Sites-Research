// Makes the proving files a browser needs to compare a price and to join a
// claim, and puts them next to the page. Adding a receipt needs a 181 MB file,
// so that one stays out. Run after either compile. It uses the zkir-v3 program
// that comes with compactc.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const params = process.env.MIDNIGHT_PARAMS ?? `${homedir()}/.cache/midnight/zk-params`;
const compactc = process.env.COMPACTC_037 ?? execFileSync("sh", ["-c", "command -v compactc"], { encoding: "utf8" }).trim();
await mkdir(at("../public/keys"), { recursive: true });
const work = await mkdtemp(join(tmpdir(), "sameprice-keys-"));
try {
  for (const circuit of ["countPrice", "joinClaim"]) {
    await copyFile(at(`../managed/same-price/zkir/${circuit}.zkir`), join(work, `${circuit}.zkir`));
    execFileSync(join(dirname(compactc), "zkir-v3"), ["compile", `${circuit}.zkir`, `${circuit}.prover`, `${circuit}.verifier`], { cwd: work, stdio: "inherit" });
    // 23 MB, or 5 MB packed. The page unpacks it. It isn't named .gz because some servers unpack those themselves.
    await writeFile(at(`../public/keys/${circuit}.prover.packed`), gzipSync(await readFile(join(work, `${circuit}.prover`)), { level: 9 }));
    for (const kind of ["verifier", "bzkir"]) await copyFile(join(work, `${circuit}.${kind}`), at(`../public/keys/${circuit}.${kind}`));
  }
} finally { await rm(work, { recursive: true }); }
// Both circuits have about 12,300 rows, so they need Midnight's public parameters for 2^14.
await copyFile(join(params, "bls_midnight_2p14"), at("../public/keys/params-14"));
