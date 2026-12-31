// Puts the public proving files next to the page, so a browser can make the
// proofs itself. Run after a full compile.
import { copyFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const params = process.env.MIDNIGHT_PARAMS ?? `${homedir()}/.cache/midnight/zk-params`;
await mkdir(at("../public/keys"), { recursive: true });
for (const circuit of ["apply", "introduce", "invite", "list", "withdraw"]) {
  for (const kind of ["prover", "verifier"]) await copyFile(at(`../managed/renters-pass/keys/${circuit}.${kind}`), at(`../public/keys/${circuit}.${kind}`));
  await copyFile(at(`../managed/renters-pass/zkir/${circuit}.bzkir`), at(`../public/keys/${circuit}.bzkir`));
}
// The sizes the five circuits use: 2^9 to 2^13 rows.
for (const k of [9, 10, 11, 13]) await copyFile(`${params}/bls_midnight_2p${k}`, at(`../public/keys/params-${k}`));
