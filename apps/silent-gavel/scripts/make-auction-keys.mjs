// Makes the proving files a browser needs to hold an auction, and puts them
// next to the page. Run after either compile. It uses the zkir-v3 program that
// comes with compactc.
import { execFileSync } from "node:child_process";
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
const work = await mkdtemp(join(tmpdir(), "silent-gavel-keys-"));
try {
  for (const circuit of ["commitBid", "revealBid", "finalize", "cancelUnfinalized"]) {
    await copyFile(at(`../managed/silent-gavel/zkir/${circuit}.zkir`), join(work, `${circuit}.zkir`));
    execFileSync(join(dirname(compactc), "zkir-v3"), ["compile", `${circuit}.zkir`, `${circuit}.prover`, `${circuit}.verifier`], { cwd: work, stdio: "inherit" });
    // 11 MB for the big ones, or about 3 MB packed. The page unpacks it. It isn't named .gz because some servers unpack those themselves.
    await writeFile(at(`../public/keys/${circuit}.prover.packed`), gzipSync(await readFile(join(work, `${circuit}.prover`)), { level: 9 }));
    for (const kind of ["verifier", "bzkir"]) await copyFile(join(work, `${circuit}.${kind}`), at(`../public/keys/${circuit}.${kind}`));
  }
} finally { await rm(work, { recursive: true }); }
// Three circuits have between 4,000 and 5,600 rows, so they need Midnight's public
// parameters for 2^13. Cancelling has 104, and needs the ones for 2^7.
for (const size of [13, 7]) await copyFile(join(params, `bls_midnight_2p${size}`), at(`../public/keys/params-${size}`));
