import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { projects } from "../apps/idea-lab/projects.mjs";
import { buildIdeaPages } from "../scripts/build-idea-pages.mjs";

test("the Pages build publishes every project, its navigation, and the existing planner", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "midnight-idea-pages-"));
  t.after(() => rm(root, { recursive: true, force: true }));

  assert.equal(await buildIdeaPages(root), 15);
  const ideas = join(root, "ideas");
  const directory = await readFile(join(ideas, "index.html"), "utf8");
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

  const planner = await readFile(join(ideas, "dust-planner", "planner", "index.html"));
  assert.deepEqual(planner, await readFile(new URL("../apps/dust-planner/index.html", import.meta.url)));
});
