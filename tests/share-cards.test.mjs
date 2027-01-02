import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildIdeaPages } from "../scripts/build-idea-pages.mjs";
import { cards } from "../scripts/share-cards/cards.mjs";
import { cardFor, shareTags, site } from "../scripts/share-cards/meta.mjs";

const repo = new URL("../", import.meta.url);
const imageOf = (html) => html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("every hosted page has a share card", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "midnight-share-cards-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await buildIdeaPages(root);

  const used = new Set(["hub", "showcase", "field-notes", "android-prover"]);
  for (const file of await readdir(root, { recursive: true })) {
    if (!file.endsWith("index.html")) continue;
    const html = await readFile(join(root, file), "utf8");
    const route = file.replaceAll("\\", "/").replace("index.html", "");
    const card = cardFor(route);
    if (card) used.add(card);
    if (html.includes("data-not-built")) {
      // Either its card is added once it is built, or the app brings its own.
      const [, app, page = ""] = route.match(/^tools\/([^/]+)\/(.*)$/) ?? [];
      if (!card) assert.deepEqual(size(await readFile(new URL(`apps/${app}/public/${page}share-card.png`, repo))), [1200, 630], route);
      continue;
    }
    assert.ok(card, route);
    assert.equal(imageOf(html), `${site}assets/share/${card}.png`, route);
    assert.equal(html.split('property="og:image"').length, 2, route);
  }
  assert.deepEqual([...used].sort(), Object.keys(cards).sort());
});

test("pages kept in the hub folder carry their card too", async () => {
  for (const [file, card, route] of [["index.html", "hub", ""], ["showcase/index.html", "showcase", "showcase/"], ["field-notes/index.html", "field-notes", "field-notes/"], ["android-prover/index.html", "android-prover", "android-prover/"], ["moonshroud/privacy/index.html", "moonshroud", "moonshroud/privacy/"]]) {
    const html = await readFile(new URL(`sites/hub/${file}`, repo), "utf8");
    assert.ok(html.includes(shareTags(card, route)), file);
  }
});

test("every card is drawn at full size", async () => {
  for (const name of Object.keys(cards)) {
    assert.deepEqual(size(await readFile(new URL(`sites/hub/assets/share/${name}.png`, repo))), [1200, 630], name);
  }
});

test("an unknown page gets no card, so the build stops", () => {
  assert.equal(cardFor("ideas/something-new/"), undefined);
  assert.equal(cardFor("tools/something-new/"), undefined);
  assert.equal(cardFor("ideas/freelance-escrow/simulator/"), "escrow");
});
