import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("sites/hub/showcase/index.html");
const posters = [...page.matchAll(/<article class="poster" id="([^"]+)"[\s\S]*?<\/article>/g)].map(([html, app]) => ({ app, html }));

test("every poster shows the app's own testnet run", () => {
  assert.equal(posters.length, 6);
  for (const { app, html } of posters) {
    const run = JSON.parse(read(`apps/${app}/live/last-run-preview.json`));
    assert.equal(run.network, "preview");
    assert.ok(html.includes(`<code>${run.address.slice(0, 8)}…${run.address.slice(-8)}</code>`), `${app}: wrong contract`);
    assert.ok(html.includes(`/apps/${app}/live/last-run-preview.json`), `${app}: no link to its run`);
    const count = html.match(/>(\d+) transactions on Preview</)?.[1];
    if (count) assert.equal(Number(count), run.steps.filter(({ tx }) => tx).length, `${app}: wrong number of transactions`);
    else assert.equal(app, "keyholders");
  }
});

test("the showcase has its pictures, its links and the limits", () => {
  for (const [, file] of page.matchAll(/(?:src|srcset|poster)="\.\/(media\/[^"]+)"/g)) assert.ok(existsSync(new URL(`../sites/hub/showcase/${file}`, import.meta.url)), file);
  for (const { app, html } of posters) assert.ok(html.includes(`href="../tools/${app}/"`), app);
  for (const phrase of ["No outside audit.", "stay on test networks", "not affiliated with the Midnight Foundation"]) assert.ok(page.includes(phrase), phrase);
  const phone = read("sites/hub/android-prover/index.html");
  assert.ok(phone.includes(page.match(/Transaction <code>([0-9a-f]{64})<\/code>/)[1]));
});

test("what you can do for real points at the part of the page that does it", () => {
  const links = [...page.matchAll(/<li><a href="\.\.\/(?:tools\/|ideas\/)?([^/"]+\/(?:real|ballot)|[^/"]+)\/(?:simulator\/)?(?:#([^"]+))?"><b>/g)].map(([, app, part]) => ({ app: { "eligibility-widget": "eligibility", "freelance-escrow": "escrow", "private-payroll": "payroll", "rotating-savings": "rosca", veilvote: "veil-vote" }[app] ?? app, part }));
  assert.deepEqual(links.map(({ app }) => app), ["veil-vote-cardano", "veil-vote-cardano/ballot", "same-price", "eligibility", "veil-vote", "nightpass", "blackbox/real", "nightward", "silent-gavel", "escrow", "payroll", "rosca", "renters-pass", "underpaid"]);
  for (const { app, part } of links) {
    const target = read(`apps/${app}/index.html`);
    if (part) assert.ok(target.includes(`id="${part}"`), app);
    else assert.ok(/\/(?:real|ballot)$/.test(app) ? target.includes("indexer.preview.midnight.network") : target.includes('value="testnet"'), app);
  }
});
