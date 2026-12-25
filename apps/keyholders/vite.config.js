import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

export default defineConfig({
  base: "./",
  plugins: [wasm()],
  build: { target: "esnext" },
  optimizeDeps: { exclude: ["@midnightntwrk/ledger-v9"] },
});
