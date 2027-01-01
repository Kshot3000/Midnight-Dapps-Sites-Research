import { cpSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// The page needs the circuits' proving files to make a real proof, and Midnight's
// public parameters for 2^9 to 2^11 rows. The full compile makes the first and
// downloads the second. They are served next to the page.
const params = process.env.MIDNIGHT_PARAMS ?? `${homedir()}/.cache/midnight/zk-params`;
const provingFiles = {
  name: "proving-files",
  closeBundle() {
    for (const folder of ["compiler", "keys", "zkir"]) {
      const from = here(`./managed/underpaid/${folder}`);
      if (existsSync(from)) cpSync(from, here(`./dist/zk/${folder}`), { recursive: true, filter: (path) => !path.endsWith(".zkir") });
      else this.warn(`No ${folder} from the compiler. Practice works, but real groups will not. Run npm run compile.`);
    }
    for (const k of [9, 10, 11]) {
      const from = `${params}/bls_midnight_2p${k}`;
      if (existsSync(from)) cpSync(from, here(`./dist/zk/params/params-${k}`));
      else this.warn(`No proving parameters in ${params}. Practice works, but real groups will not. Run npm run compile.`);
    }
  },
};

export default defineConfig({
  base: "./",
  plugins: [wasm(), provingFiles],
  worker: { format: "es", plugins: () => [wasm()] },
  build: { target: "esnext" },
  server: { fs: { allow: ["../.."] } },
  optimizeDeps: {
    exclude: ["@midnight-ntwrk/compact-runtime", "@midnightntwrk/onchain-runtime-v4"],
    include: ["@midnight-ntwrk/compact-runtime > object-inspect"],
  },
});
