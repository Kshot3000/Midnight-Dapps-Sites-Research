import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// A wallet needs the circuits' proving files to make a real proof. They come
// out of the full compile and are served next to the page.
const provingFiles = {
  name: "proving-files",
  closeBundle() {
    for (const folder of ["compiler", "keys", "zkir"]) {
      const from = here(`./managed/underpaid/${folder}`);
      if (existsSync(from)) cpSync(from, here(`./dist/zk/${folder}`), { recursive: true, filter: (path) => !path.endsWith(".zkir") });
      else this.warn(`No ${folder} from the compiler. Practice works, but real groups will not. Run npm run compile.`);
    }
  },
};

export default defineConfig({
  base: "./",
  plugins: [wasm(), provingFiles],
  build: { target: "esnext" },
  server: { fs: { allow: ["../.."] } },
  optimizeDeps: {
    exclude: ["@midnight-ntwrk/compact-runtime", "@midnightntwrk/onchain-runtime-v4"],
    include: ["@midnight-ntwrk/compact-runtime > object-inspect"],
  },
});
