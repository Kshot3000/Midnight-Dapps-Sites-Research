import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { projects } from "../apps/idea-lab/projects.mjs";
import { buildIdeaPages } from "../scripts/build-idea-pages.mjs";
import { cardFor, shareTags } from "../scripts/share-cards/meta.mjs";

test("the Pages build publishes every project, its navigation, and the existing planner", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "midnight-idea-pages-"));
  t.after(() => rm(root, { recursive: true, force: true }));

  assert.equal(await buildIdeaPages(root), projects.length);
  const ideas = join(root, "ideas");
  const directory = await readFile(join(ideas, "index.html"), "utf8");
  assert.ok(directory.includes("Explore " + projects.length + " Midnight projects"));
  assert.match(directory, /href="\.\.\/blackbox\/">Open BlackBox simulator/);
  const { attribution } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.deepEqual(
    [...directory.matchAll(/class="idea-card" href="\.\/([^/]+)\/"/g)].map((match) => match[1]),
    projects.map(({ slug }) => slug),
  );

  const pages = await Promise.all(projects.map(async ({ slug, examples }, index) => {
    const page = await readFile(join(ideas, slug, "index.html"), "utf8");
    assert.ok(page.includes('data-project="' + slug + '"'), slug);
    assert.ok(page.includes('href="../' + projects[(index + 1) % projects.length].slug + '/"'), slug);
    if (examples) {
      assert.match(page, /id="scenario-form"/);
      assert.equal([...page.matchAll(/<option value=/g)].length, examples.length);
    } else {
      assert.match(page, /What you can try today/);
    }
    return page;
  }));
  for (const page of [directory, ...pages]) {
    const footer = page.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1];
    for (const value of Object.values(attribution)) assert.ok(footer?.includes(value));
  }

  // The build adds only the share card tags to pages copied from an app.
  const withCard = async (source, route) => (await readFile(new URL(source, import.meta.url), "utf8"))
    .replace("</title>", () => `</title>\n${shareTags(cardFor(route), route)}`);
  const planner = await readFile(join(ideas, "dust-planner", "planner", "index.html"), "utf8");
  assert.equal(planner, await withCard("../apps/dust-planner/index.html", "ideas/dust-planner/planner/"));
  const blackbox = await readFile(join(root, "blackbox", "index.html"), "utf8");
  assert.equal(blackbox, await withCard("../apps/blackbox/ui/index.html", "blackbox/"));
  const auction = await readFile(join(ideas, "silent-gavel", "index.html"), "utf8");
  assert.match(auction, /Simulated ledger output/);
  assert.match(auction, /clearing price/);
  assert.match(auction, /Run the compiled simulator locally/);
  assert.doesNotMatch(auction, /href="\.\/simulator\/"/);
  // Pages with a contract link its latest testnet run. Ideas without one don't claim a run.
  const run = JSON.parse(await readFile(new URL("../apps/silent-gavel/live/last-run-preview.json", import.meta.url), "utf8"));
  const day = new Date(run.date).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  assert.ok(auction.includes(`Preview testnet with real proofs on ${day}. <a href="https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/apps/silent-gavel/live/last-run-preview.json">`));
  assert.doesNotMatch(await readFile(join(ideas, "eclipse", "index.html"), "utf8"), /with real proofs/);
  const passport = await readFile(join(ideas, "nightpass", "index.html"), "utf8");
  assert.match(passport, /apps\/nightpass\/README\.md/);
  assert.match(passport, /NightAttest testnet evidence/);
  for (const file of ["blackbox.css", "blackbox.mjs", "evidence.mjs", "simulation.mjs", "assets/vault.webp", "check-3d.js", "opening.js", "scene.js", "icon.svg", "fonts/host-grotesk.woff2"]) {
    const published = await readFile(join(root, "blackbox", file));
    assert.deepEqual(published, await readFile(new URL("../apps/blackbox/ui/" + file, import.meta.url)));
  }
});
