import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

export default defineConfig({
  base: "./",
  plugins: [wasm()],
  optimizeDeps: { exclude: ["@midnightntwrk/onchain-runtime-v4"] },
});
