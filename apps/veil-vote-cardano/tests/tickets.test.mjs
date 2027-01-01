import assert from "node:assert/strict";
import { test } from "node:test";
import { stakeAddress } from "../src/cardano.mjs";
import { freeTickets, ticketSecret } from "../src/tickets.mjs";
import { person, start } from "./helpers.mjs";

const seed = "5e".repeat(32);

test("a ticket is free once its wallet has signed in, until somebody votes with it", async () => {
  const people = [person(1, 500n), person(2, 1200n), person(3, 500n)].map((who, index) => ({ ...who, ticket: { secret: ticketSecret(seed, index), ada: who.ada } }));
  const open = { ticketSeed: seed, practiceVoters: people.map(({ hash, tag, ada }) => [stakeAddress(hash, tag), String(ada)]) };
  const vote = await start(people);
  await vote.ready();
  const free = () => freeTickets(open, vote.poll.ledger());
  assert.deepEqual(free(), []);
  for (const who of people.slice(0, 2)) { await vote.prove(who); await vote.signIn(who); }
  assert.deepEqual(free().map(({ ada }) => ada), [500n, 1200n]);
  const [{ secret, ada, marker }] = free();
  await vote.vote({ ticket: { secret, ada } }, "no");
  assert.ok(vote.poll.ledger().ballots.member(marker));
  assert.deepEqual(free().map(({ ada }) => ada), [1200n]);
});

test("every ticket has a secret of its own", () => {
  assert.equal(new Set(Array.from({ length: 300 }, (_, index) => Buffer.from(ticketSecret(seed, index)).toString("hex"))).size, 300);
  assert.notDeepEqual(ticketSecret(seed, 0), ticketSecret("5f".repeat(32), 0));
});
