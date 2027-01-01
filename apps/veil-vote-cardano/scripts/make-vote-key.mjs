// Makes the proving files a browser needs to cast a vote, and puts them next to
// the page. Only the small "vote" circuit: the sign-in ones are far bigger.
// Run after either compile. It uses the zkir-v3 program that comes with compactc.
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
const work = await mkdtemp(join(tmpdir(), "veilvote-key-"));
try {
  await copyFile(at("../managed/veil-vote-cardano/zkir/vote.zkir"), join(work, "vote.zkir"));
  execFileSync(join(dirname(compactc), "zkir-v3"), ["compile", "vote.zkir", "vote.prover", "vote.verifier"], { cwd: work, stdio: "inherit" });
  // 25 MB, or 6 MB packed. The page unpacks it. It isn't named .gz because some servers unpack those themselves.
  await writeFile(at("../public/keys/vote.prover.packed"), gzipSync(await readFile(join(work, "vote.prover")), { level: 9 }));
  for (const name of ["vote.verifier", "vote.bzkir"]) await copyFile(join(work, name), at(`../public/keys/${name}`));
} finally { await rm(work, { recursive: true }); }
// The vote has 12,157 rows, so it needs Midnight's public parameters for 2^14.
await copyFile(join(params, "bls_midnight_2p14"), at("../public/keys/params-14"));
