import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { COSTS } from "../apps/compact-playground/src/costs.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("sites/hub/field-notes/index.html");

test("the chart shows the measured rows, longest bar first", () => {
  const bars = [...page.matchAll(/<li data-piece="([^"]+)">.*?<b>([\d,]+)<\/b><i style="--w: ([\d.]+)%">/g)].map(([, piece, rows, width]) => ({ piece, rows: Number(rows.replaceAll(",", "")), width: Number(width) }));
  assert.equal(bars.length, 8);
  const blake = Number(read("apps/veil-vote-cardano/README.md").match(/Prove a stake key \(BLAKE2b\) \| ([\d,]+)/)[1].replaceAll(",", ""));
  for (const [index, { piece, rows, width }] of bars.entries()) {
    assert.equal(rows, piece === "stake-key" ? blake : COSTS.pieces.find(({ id }) => id === piece)?.first, piece);
    assert.ok(Math.abs(width - (rows / bars[0].rows) * 100) < 0.01, piece);
    if (index) assert.ok(rows < bars[index - 1].rows, piece);
  }
});

test("every note links to something that is really here", () => {
  const notes = [...page.matchAll(/<article>([\s\S]*?)<\/article>/g)].map(([, html]) => html);
  assert.equal(notes.length, 13);
  for (const html of notes) assert.match(html, /<a href=|<pre>/);
  const files = [...page.matchAll(/Midnight-Dapps-Sites-Research\/blob\/main\/([^"]+)"/g)].map(([, path]) => path);
  assert.ok(files.length >= 10);
  for (const file of files) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
});

test("the numbers in the notes match where they came from", () => {
  const runs = read("scripts/testnet/README.md"), vote = read("apps/veil-vote-cardano/README.md");
  for (const phrase of ["20,442 bytes", "Transaction would exhaust the block limits"]) { assert.ok(page.includes(phrase), phrase); assert.ok(runs.includes(phrase), phrase); }
  assert.ok(vote.includes("| Vote | 11,197 |") && page.includes("11,197-row"));
  assert.ok(read("scripts/testnet/wallet.mjs").includes("size: 1000, timeout: 100, spacing: 0"));
  assert.ok(page.includes("not affiliated with the Midnight Foundation"));
});
