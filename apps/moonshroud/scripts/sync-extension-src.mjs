// Moonshroud extension bundling (CLAUDE-SHROUD-10).
//
// An MV3 extension package can only load modules inside its own root,
// so the popup cannot import ../src/*.mjs from the app folder — loaded
// unpacked that way, every module 404s (GROK-58 F1). The extension
// therefore carries byte-identical copies of the app sources under
// extension/src/. This script refreshes those copies from src/; the
// extension tests fail if a copy drifts from its source, so the two
// can never silently diverge. Run: node scripts/sync-extension-src.mjs
import { copyFile, mkdir } from "node:fs/promises";

const MODULES = ["review.mjs", "samples.mjs", "mediate.mjs", "vault.mjs", "backup.mjs", "chrome-storage.mjs"];
await mkdir(new URL("../extension/src/", import.meta.url), { recursive: true });
for (const name of MODULES) {
  await copyFile(new URL(`../src/${name}`, import.meta.url), new URL(`../extension/src/${name}`, import.meta.url));
  console.log(`synced extension/src/${name} from src/${name}`);
}
