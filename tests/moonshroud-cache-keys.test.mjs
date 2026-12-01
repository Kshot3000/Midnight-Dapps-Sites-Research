import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-25: the Moonshroud pages cache-bust their assets with
// ?v= keys, but four keys had gone stale — the asset changed in a
// later slice and the key did not move, so a returning visitor's
// browser (or the GitHub Pages CDN) could serve JS/CSS that no
// longer matches the page. Found by audit against git history:
//   index.html  vault-ui.js  ?v=4 set in slice 14; the file changed
//               again in slices 18 and 20 -> key is now 6.
//   popup.html  popup-vault.js ?v=3 set in slice 17; the file changed
//               again in slices 22 and 24 -> key is now 5.
//   popup.html  popup.js ?v=2 set in slice 5; the file changed again
//               in slice 10 -> key is now 3.
//   popup.html  popup.css ?v=1 set in slice 3; the file changed again
//               in slice 8 -> key is now 2.
// shroud.css?v=2 and shroud-ui.js?v=2 were bumped in the same slices
// that last changed them and are correct as they stand.
// CLAUDE-SHROUD-26 changed vault-ui.js again (GROK-66 F2) -> key 7.
// CLAUDE-SHROUD-28 changed popup-vault.js with the key left at 5 —
// the missed bump GROK-69 F1/F3 record; slice 29's move to 6 covered it.
// CLAUDE-SHROUD-29 changed vault-ui.js and popup-vault.js again
// (change-passphrase surfaces) -> keys 8 and 6.
// CLAUDE-SHROUD-30 changed popup-vault.js again -> key 7.
// CLAUDE-SHROUD-31 changed vault-ui.js and popup-vault.js again
// (entry edit + remove surfaces) -> keys 9 and 8.
// CLAUDE-SHROUD-32 changed vault-ui.js and popup-vault.js again
// (entry filter surfaces) -> keys 10 and 9.
// CLAUDE-SHROUD-33 changed vault-ui.js and popup-vault.js again
// (passphrase confirmation) -> keys 11 and 10.
// CLAUDE-SHROUD-34 changed vault-ui.js and popup-vault.js again
// (hide-revealed-secret control) -> keys 12 and 11.
// CLAUDE-SHROUD-35 changed popup-vault.js again (Forget reads the
// stored blob before clearing, GROK-71 F3) -> key 12.
// CLAUDE-SHROUD-36 changed vault-ui.js and popup-vault.js again
// (revealed-secret auto-hide timer) -> keys 13 and 13.
// CLAUDE-SHROUD-37 changed vault-ui.js and popup-vault.js again
// (idle auto-lock timer) -> keys 14 and 14.
// GROK-75 changed shroud.css and popup.css (visual-only moonlit
// shroud theme) -> keys 3 and 3.
// GROK-77 changed shroud.css and popup.css again (bold black-and-white
// theme, Midnight symbol, Moonshroud icon) -> keys 4 and 4.
// CLAUDE-SHROUD-39 changed shroud-ui.js (review-your-own-request
// panel on the review page) -> key 3.
// CLAUDE-SHROUD-41 changed popup.js (the same panel in the
// extension popup) -> key 4.
// CLAUDE-SHROUD-38 changed vault-ui.js and popup-vault.js again
// (GROK-72 F2 startEdit re-render) -> keys 15 and 15.
// CLAUDE-SHROUD-47 changed popup-vault.js again (GROK-74 F1
// forget re-entry guard) -> key 16. vault-ui.js is unchanged in
// slice 47; the slice's adapter fix is in the chrome-storage
// module under the app source folder, which carries no cache
// key (see GROK-74 F7, still open).
//
// The EXPECTED table below is the guard: it pins every ?v= reference
// in both HTML files. Any change to one of these assets MUST bump its
// key in the HTML and in this table in the same PR — a mismatch in
// either direction fails here instead of reaching a visitor.
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");

const EXPECTED = {
  "apps/moonshroud/index.html": {
    "shroud.css": 4,
    "shroud-ui.js": 3,
    "vault-ui.js": 15,
  },
  "apps/moonshroud/extension/popup.html": {
    "popup.css": 4,
    "popup.js": 4,
    "popup-vault.js": 16,
  },
};

for (const [htmlPath, assets] of Object.entries(EXPECTED)) {
  test(`${htmlPath} carries the pinned cache keys`, () => {
    const html = read(htmlPath);
    const found = {};
    for (const match of html.matchAll(/([\w.-]+\.(?:js|css))\?v=(\d+)/g)) {
      found[match[1]] = Number(match[2]);
    }
    assert.deepEqual(found, assets);
  });
}

test("every Moonshroud HTML asset reference carries a cache key", () => {
  for (const htmlPath of Object.keys(EXPECTED)) {
    const html = read(htmlPath);
    const refs = [...html.matchAll(/(?:src|href)="\.\/([\w.-]+\.(?:js|css))(?:\?v=\d+)?"/g)].map((m) => m[1]);
    assert.ok(refs.length > 0, `${htmlPath} references no local assets`);
    for (const ref of refs) {
      assert.ok(
        html.includes(`${ref}?v=`),
        `${htmlPath} references ${ref} without a ?v= cache key`,
      );
    }
  }
});
