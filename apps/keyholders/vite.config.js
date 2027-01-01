import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

export default defineConfig({
  base: "./",
  plugins: [wasm()],
  build: { target: "esnext" },
  optimizeDeps: { exclude: ["@midnightntwrk/ledger-v9"] },
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL(".", import.meta.url)),
        fileURLToPath(new URL("../../sites/world/", import.meta.url)),
      ],
    },
  },
});
