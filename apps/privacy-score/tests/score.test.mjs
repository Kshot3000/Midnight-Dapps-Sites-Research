import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { DIRECTORY } from "../src/directory.mjs";
import { gradeFor, scoreDirectory, scoreEntry, validateEntry } from "../src/score.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const fixture = (overrides = {}) => ({
  id: "fixture",
  name: "Fixture",
  appPath: "apps/privacy-score",
  evidence: "apps/privacy-score/README.md",
  network: "local-only",
  summary: "Synthetic scoring fixture.",
  shares: [],
  proves: [],
  keepsPrivate: [],
  collectsOffChain: [],
  ...overrides,
});

test("a dApp that exposes nothing scores 100 / A", () => {
  const result = scoreEntry(fixture({ keepsPrivate: ["everything"] }));
  assert.equal(result.score, 100);
  assert.equal(result.grade, "A");
});

test("rubric deductions: off-chain −15, sensitive share −10, public-by-design share −5", () => {
  const result = scoreEntry(
    fixture({
      collectsOffChain: ["payload to a configured server"],
      shares: [
        { item: "home address", sensitive: true },
        { item: "winning price", sensitive: false },
      ],
    }),
  );
  assert.equal(result.score, 70);
  assert.equal(result.grade, "C");
  assert.equal(result.findings.filter((f) => f.includes("−")).length, 3);
});

test("score floors at 0 and grades span A–F", () => {
  const worst = scoreEntry(fixture({ collectsOffChain: ["a", "b", "c", "d", "e", "f", "g"] }));
  assert.equal(worst.score, 0);
  assert.equal(worst.grade, "F");
  assert.equal(gradeFor(90), "A");
  assert.equal(gradeFor(75), "B");
  assert.equal(gradeFor(60), "C");
  assert.equal(gradeFor(40), "D");
  assert.equal(gradeFor(39), "F");
});

test("validation rejects malformed entries and unknown networks", () => {
  assert.throws(() => validateEntry(fixture({ network: "devnet" })), /entry\.network/);
  assert.throws(() => validateEntry(fixture({ shares: [{ item: "x" }] })), /shares item/);
  assert.throws(() => validateEntry(fixture({ page: "https://example.com/" })), /entry\.page/);
  assert.throws(() => validateEntry(fixture({ proves: "yes" })), /entry\.proves/);
  assert.throws(() => scoreDirectory([fixture(), fixture()]), /duplicate entry id/);
});

test("directory covers the repo's own apps, each backed by a file that exists", () => {
  assert.ok(DIRECTORY.length >= 19, `expected at least 19 entries, got ${DIRECTORY.length}`);
  for (const entry of DIRECTORY) {
    validateEntry(entry);
    assert.ok(existsSync(join(repoRoot, entry.appPath)), `${entry.id}: appPath missing: ${entry.appPath}`);
    assert.ok(existsSync(join(repoRoot, entry.evidence)), `${entry.id}: evidence missing: ${entry.evidence}`);
  }
});

test("every directory entry proves or keeps something private — a Midnight directory entry with neither is suspect", () => {
  for (const entry of DIRECTORY) {
    assert.ok(entry.proves.length + entry.keepsPrivate.length >= 1, `${entry.id} declares no proves/keepsPrivate`);
  }
});

test("directory scores are deterministic, in range, and sorted best-first", () => {
  const scored = scoreDirectory(DIRECTORY);
  assert.equal(scored.length, DIRECTORY.length);
  for (const { result } of scored) {
    assert.ok(result.score >= 0 && result.score <= 100, `${result.id} score out of range`);
    assert.equal(result.grade, gradeFor(result.score));
  }
  for (let i = 1; i < scored.length; i++) {
    assert.ok(scored[i - 1].result.score >= scored[i].result.score, "not sorted by score");
  }
  assert.deepEqual(
    scoreDirectory(DIRECTORY).map((s) => [s.result.id, s.result.score]),
    scored.map((s) => [s.result.id, s.result.score]),
  );
});

test("a caveat that an app's own README states always costs points", () => {
  const scores = Object.fromEntries(scoreDirectory(DIRECTORY).map(({ result }) => [result.id, `${result.score} ${result.grade}`]));
  assert.deepEqual(scores, {
    "dust-planner": "85 B",
    "idea-lab": "100 A",
    "android-prover": "85 B",
    nightpass: "85 B",
    "proof-station": "85 B",
    nightattest: "75 B",
    "silent-gavel": "75 B",
    rosca: "85 B",
    "veil-vote": "80 B",
    eligibility: "75 B",
    escrow: "75 B",
    nightward: "70 C",
    payroll: "70 C",
    blackbox: "50 D",
    "same-price": "80 B",
    underpaid: "70 C",
    "veil-vote-cardano": "65 C",
    "renters-pass": "50 D",
    "signed-nobody": "45 D",
  });
  const handsOff = (id) => DIRECTORY.find((entry) => entry.id === id).collectsOffChain.join(" ");
  assert.match(handsOff("proof-station"), /Docker/);
  assert.match(handsOff("nightattest"), /issuer/);
  assert.match(handsOff("silent-gavel"), /losing bids included/);
  assert.match(handsOff("android-prover"), /payload/);
  assert.match(handsOff("eligibility"), /issuer/);
  assert.match(handsOff("payroll"), /salary and tenure/);
  assert.match(handsOff("nightward"), /records/);
  assert.match(handsOff("escrow"), /arbiter/);
  assert.match(handsOff("blackbox"), /administrator.*investigator/);
  assert.match(handsOff("underpaid"), /remote server/);
  assert.match(handsOff("veil-vote-cardano"), /two of the three keepers/);
  assert.match(handsOff("renters-pass"), /payroll and screening companies.*landlord/);
  assert.match(handsOff("signed-nobody"), /mail server.*reader/);
  const sensitive = (id) => DIRECTORY.find((entry) => entry.id === id).shares.filter((share) => share.sensitive).map((share) => share.item).join(" ");
  assert.match(sensitive("veil-vote"), /opened ballot/);
  assert.match(sensitive("blackbox"), /can be guessed/);
  assert.match(sensitive("same-price"), /the shop can work out/);
  assert.match(sensitive("renters-pass"), /share of the rent/);
  assert.match(sensitive("signed-nobody"), /hidden only among.*first letter/);
  assert.match(sensitive("veil-vote-cardano"), /stake address/);
});
