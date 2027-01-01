import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COSTS } from "../src/costs.mjs";
import { loadCatalogue } from "../src/catalogue.mjs";
import { plan } from "../src/plan.mjs";
import { PIECES, probe } from "../tools/pieces.mjs";

test("the planner comes within 2 rows of what the compiler counted", () => {
  // Circuits written by hand from several pieces and compiled with compactc 0.37.0 on 2027-01-01.
  for (const [counts, size, rows] of [
    [{ transientHash: 4, schnorr: 1, merkle20NoLeaf: 1, less64: 3 }, 12, 2309],
    [{ persistentHash32: 3, equal32: 2, write32: 2, merkle20: 1 }, 14, 8995],
    [{ ecMulGenerator: 7, ecMul: 7, ecAdd: 9, transientHash: 12, persistentHash32: 4 }, 14, 13222],
    [{ keccak256: 2, ecdsa: 1 }, 16, 53110],
    [{ persistentHash256: 1, persistentCommit: 2, sha512: 1, transientHash32: 5 }, 15, 22259],
  ]) {
    const planned = plan(counts);
    assert.ok(Math.abs(planned.rows - rows) <= 2, `${planned.rows} is not ${rows}`);
    assert.equal(planned.size, size);
  }
});

test("a table is never too small for its rows, and nothing planned is the smallest one", () => {
  assert.deepEqual([plan({}).size, plan({}).used.length], [6, 0]);
  for (let count = 1; count < 400; count += 7) {
    const { rows, table, full } = plan({ transientHash: count });
    assert.ok(rows < table && full < 1);
  }
  // Looks small, but SHA-256 needs a big table to begin with.
  assert.equal(plan({ persistentHash32: 1 }).size, 13);
});

test("every piece and every pattern's circuits are measured", () => {
  assert.deepEqual(COSTS.pieces.map(({ id, name }) => [id, name]), PIECES.map(({ id, name }) => [id, name]));
  const withCode = loadCatalogue().entries.filter(({ hasSnippet }) => hasSnippet).map(({ id }) => id);
  assert.deepEqual(Object.keys(COSTS.patterns).sort(), withCode.sort());
  assert.match(probe(PIECES.slice(0, 1), [2]), /transientHash_2_1_out\(\)/);
});

test("the page's example numbers are the measured ones", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const rows = (id) => COSTS.pieces.find((piece) => piece.id === id).rows;
  assert.equal(Number(html.match(/as many rows as (\d+) /)[1]), Math.round(rows("persistentHash32") / rows("transientHash")));
  assert.ok(rows("schnorr") < rows("persistentHash32"));
});
