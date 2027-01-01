import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { random, seconds, waitUntil } from "../scenario.mjs";

const AMOUNT = 10n;
const HOUR = 3600; // The shortest window the contract allows.
// The contract takes a time up to ten minutes old, never one in the future.
const now = () => BigInt(seconds() - 60);
// The contract turns this down with its own message.
const noPath = (depth) => ({ leaf: new Uint8Array(32), path: Array.from({ length: depth }, () => ({ sibling: { field: 0n }, goes_left: false })) });

export default {
  witnesses: (pure) => ({
    organizerSecret: ({ privateState }) => [privateState, privateState.organizer],
    memberSecret: ({ privateState }) => [privateState, privateState.secret],
    memberSlot: ({ privateState }) => [privateState, privateState.slot],
    memberPath: ({ privateState, ledger }) => [privateState, ledger.memberTree.findPathForLeaf(pure.memberCommitment(privateState.secret)) ?? noPath(3)],
    contributionPath: ({ privateState, ledger }, round) => [privateState, ledger.contributionTree.findPathForLeaf(pure.contributionNullifier(round, privateState.secret)) ?? noPath(6)],
    drawSeed: ({ privateState }) => [privateState, privateState.seed],
    drawSalt: ({ privateState }) => [privateState, privateState.salt],
  }),

  async run({ deploy, pure, check }) {
    const organizer = { organizer: random() };
    const start = async (name, size) => {
      const circle = await deploy(`${name} was set up for ${size} members`, [random(), BigInt(size), AMOUNT, pure.organizerKey(organizer.organizer), BigInt(HOUR)]);
      const members = Array.from({ length: size }, (_, slot) => ({ name: `Member ${slot + 1}`, secret: random(), slot: BigInt(slot) }));
      for (const member of members) await circle.does(`${member.name} joined`, member, "join");
      await circle.does("The organizer started it", organizer, "startCircle");
      return { ...circle, members };
    };
    const pay = async (circle, member) => circle.does(`${member.name} paid in`, member, "contribute", (await circle.read()).round, AMOUNT);
    const enter = async (circle, member) => {
      Object.assign(member, { seed: randomBytes(8).readBigUInt64BE(), salt: random() });
      await circle.does(`${member.name} entered the draw with a sealed number`, member, "commitDraw", now());
    };
    const show = (circle, member) => circle.does(`${member.name} showed their number`, member, "revealDraw", now());
    const draw = async (circle) => {
      await circle.does("The numbers picked who gets the pot", {}, "draw", now());
      const { receiverByRound, round } = await circle.read();
      return circle.members[Number(receiverByRound.lookup(round))];
    };

    const whole = await start("The first circle", 3);
    let waiting = whole.members;
    for (const round of [1, 2, 3]) {
      for (const member of whole.members) await pay(whole, member);
      if (round === 1) await whole.refuses("Nobody can pay twice in a round", "already contributed this round", whole.members[0], "contribute", 1n, AMOUNT);
      for (const member of waiting) await enter(whole, member);
      if (round === 2) await whole.refuses("Somebody who was paid can't enter again", "already been paid", whole.members.find((member) => !waiting.includes(member)), "commitDraw", now());
      for (const member of waiting) await show(whole, member);
      const winner = await draw(whole);
      assert.ok(waiting.includes(winner));
      if (round === 1) await whole.refuses("Somebody else can't take the pot", "Only that round's drawn receiver", waiting.find((member) => member !== winner), "claim", 1n);
      await whole.does(`${winner.name} took the pot of 30`, winner, "claim", BigInt(round));
      waiting = waiting.filter((member) => member !== winner);
    }
    const end = await whole.read();
    assert.deepEqual([end.completed, end.closedEarly, end.totalPaidOut, end.paidCount], [true, false, 90n, 3n]);
    check("Each member got the pot once, 90 in all, and the circle finished");

    // Three circles where somebody doesn't turn up. They share one hour of waiting.
    const missed = await start("The second circle", 3);
    const [alice, bob, carol] = missed.members;
    await pay(missed, alice);
    await pay(missed, bob);
    await enter(missed, alice);
    await enter(missed, bob);
    await missed.refuses("Member 3 hasn't paid, so they can't enter", "must pay for it before entering the draw", { ...carol, seed: 1n, salt: random() }, "commitDraw", now());
    await missed.refuses("The others can't rush past member 3", "Other members can still commit", alice, "revealDraw", now());

    const aside = await start("The third circle", 2);
    for (const step of [pay, enter, show]) for (const member of aside.members) await step(aside, member);
    const absent = await draw(aside);
    await aside.refuses("The pot can't be set aside while there's time to take it", "still has time to claim", {}, "moveOn");

    const closed = await start("The fourth circle", 2);
    await pay(closed, closed.members[0]);
    await closed.does("Member 2 never paid, so member 1 gave notice", closed.members[0], "giveCloseNotice", now());
    await closed.refuses("It can't be closed during the notice", "still have time to continue", {}, "moveOn");

    await waitUntil(seconds() + HOUR);

    await show(missed, alice);
    await show(missed, bob);
    const winner = await draw(missed);
    await missed.does(`${winner.name} took the pot of 20`, winner, "claim", 1n);
    await missed.does("Member 3 paid for the round they missed", carol, "contribute", 1n, AMOUNT);
    await missed.refuses("They can't pay for it twice", "already paid for that round", carol, "contribute", 1n, AMOUNT);
    assert.deepEqual([(await missed.read()).round, (await missed.read()).totalPaidOut], [2n, 30n]);
    check("The second circle went on, and the late payment was added to the pot");

    await aside.does("The pot was set aside, so the circle could go on", {}, "moveOn");
    await aside.refuses("Somebody else can't take it", "Only that round's drawn receiver", aside.members.find((member) => member !== absent), "claim", 1n);
    await aside.does(`${absent.name} came back for it`, absent, "claim", 1n);
    assert.deepEqual([(await aside.read()).round, (await aside.read()).totalPaidOut], [2n, 20n]);
    check("The third circle is in its second round");

    await closed.does("The notice ended, so the circle closed", {}, "moveOn");
    await closed.refuses("Member 2 paid nothing, so gets nothing back", "made no payment in the closed round", closed.members[1], "takeRefund");
    await closed.does("Member 1 took their payment back", closed.members[0], "takeRefund");
    await closed.refuses("They can't take it twice", "already taken this payment back", closed.members[0], "takeRefund");
    assert.deepEqual([(await closed.read()).closedEarly, (await closed.read()).totalRefunded], [true, 10n]);
    check("The fourth circle closed early and returned 10");
  },
};
