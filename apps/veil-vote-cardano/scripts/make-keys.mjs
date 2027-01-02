// Makes the proving files a browser needs, and puts them next to the pages. Only the
// small circuits: the sign-in ones of the big contract are far too large for a page.
// Run after either compile. It uses the zkir-v3 program that comes with compactc.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const params = process.env.MIDNIGHT_PARAMS ?? `${homedir()}/.cache/midnight/zk-params`;
const compactc = process.env.COMPACTC_037 ?? execFileSync("sh", ["-c", "command -v compactc"], { encoding: "utf8" }).trim();

for (const [contract, folder, circuits] of [
  ["veil-vote-cardano", "../public/keys", ["vote"]],
  ["open-ballot", "../public/keys/open", ["signIn", "beKeeper", "vote", "openTotal"]],
]) {
  await mkdir(at(folder), { recursive: true });
  const work = await mkdtemp(join(tmpdir(), "veilvote-keys-"));
  try {
    for (const circuit of circuits) {
      await copyFile(at(`../managed/${contract}/zkir/${circuit}.zkir`), join(work, `${circuit}.zkir`));
      const { status, stderr } = spawnSync(join(dirname(compactc), "zkir-v3"), ["compile", `${circuit}.zkir`, `${circuit}.prover`, `${circuit}.verifier`], { cwd: work, encoding: "utf8" });
      console.log(stderr.trim());
      if (status) throw new Error(`No keys for ${circuit}.`);
      // It isn't named .gz because some servers unpack those themselves. The page unpacks it.
      await writeFile(at(`${folder}/${circuit}.prover.packed`), gzipSync(await readFile(join(work, `${circuit}.prover`)), { level: 9 }));
      for (const kind of ["verifier", "bzkir"]) await copyFile(join(work, `${circuit}.${kind}`), at(`${folder}/${circuit}.${kind}`));
      // Midnight's public parameters for a circuit of this size.
      const size = /k=(\d+)/.exec(stderr)[1];
      await copyFile(join(params, `bls_midnight_2p${size}`), at(`${folder}/params-${size}`));
    }
  } finally { await rm(work, { recursive: true }); }
}
