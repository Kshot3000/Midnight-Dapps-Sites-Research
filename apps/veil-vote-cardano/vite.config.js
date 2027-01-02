import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

export default defineConfig({
  base: "./",
  plugins: [wasm()],
  worker: { format: "es", plugins: () => [wasm()] },
  // The ballots people start have a page of their own.
  build: { target: "esnext", rolldownOptions: { input: ["index.html", "ballot/index.html"] } },
  server: { fs: { allow: ["../.."] } },
  optimizeDeps: {
    exclude: ["@midnight-ntwrk/compact-runtime", "@midnightntwrk/onchain-runtime-v4"],
    include: ["@midnight-ntwrk/compact-runtime > object-inspect"],
  },
});
