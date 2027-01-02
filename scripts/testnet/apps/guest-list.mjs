// NightPass's second contract, the one that runs a real guest list.
import assert from "node:assert/strict";
import { readContract } from "../../../apps/nightpass/src/chain.mjs";
import { codesFor, contract, isInside, isUnused, lockTitle, newDoorCode, newLinkKey, newSecret, questionFor, readList } from "../../../apps/nightpass/src/list.mjs";
import * as sender from "../../../apps/nightpass/src/send.mjs";
import { loadForPage } from "../page-sender.mjs";
import { seconds, waitUntil } from "../scenario.mjs";

export default {
  source: "apps/nightpass/contract/guest-list.compact",
  // The page's own sender runs it, with the page's proving files.
  load: (provider) => loadForPage(provider, "nightpass", { contract, pure: {}, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, check }) {
    async function open(what, names, lasts) {
      const link = newLinkKey(), ends = seconds() + lasts, guests = names.map((name) => ({ name, invitation: newSecret(), secret: newSecret() }));
      const list = await deploy(what, [await lockTitle("Ada’s birthday", link), BigInt(guests.length), BigInt(ends), codesFor(guests.map(({ invitation }) => invitation))]);
      return Object.assign(list, {
        ends, guests, view: async () => readList(await list.read(), link, seconds()),
        takes: ({ invitation, secret }, with_ = invitation) => [{ invitation: with_, passSecret: secret }, "take"],
        enters: async ({ secret }, code) => [{ passSecret: secret }, "enter", await questionFor(list.address, code)],
      });
    }

    const list = await open("Ada made a list for three guests", ["Ben", "Cleo", "Dev"], 360), [ben, cleo, dev] = list.guests;
    await sender.inspect(await readContract("preview", list.address), list.prover);
    check("It is this page's contract, and nobody can change it");
    await list.does("Ben swapped his invitation for a pass", ...list.takes(ben));
    await list.does("Cleo swapped hers", ...list.takes(cleo));
    await list.refuses("An invitation works once", "This invitation was used already", ...list.takes({ secret: newSecret() }, ben.invitation));
    await list.refuses("Nobody can make up an invitation", "This invitation was used already, or isn't on the list", ...list.takes({ secret: newSecret() }, newSecret()));

    const first = newDoorCode();
    await list.refuses("Dev has an invitation but no pass yet", "This pass isn't on the list", ...await list.enters(dev, first));
    await list.does("Somebody came in. It was Cleo, but the door can't tell", ...await list.enters(cleo, first));
    let view = await list.view();
    assert.ok(view.record.answered.member(await questionFor(list.address, first)) && isInside(view, cleo.secret) && !isInside(view, ben.secret));
    check("The door sees that its code was answered by a pass that hadn't come in before");
    await list.refuses("A pass works once", "This pass came in already", ...await list.enters(cleo, newDoorCode()));
    await list.refuses("A code works once", "Somebody came in on this code already", ...await list.enters(ben, first));
    await list.does("Somebody else came in on the next code", ...await list.enters(ben, newDoorCode()));
    view = await list.view();
    assert.deepEqual([view.size, view.taken, view.inside, isUnused(view, dev.invitation)], [3, 2, 2, true]);
    check("Two of three passes were picked up, and two came in");

    await waitUntil(list.ends);
    await list.refuses("After closing time nobody gets a pass", "This list is closed", ...list.takes(dev));
    view = await list.view();
    assert.deepEqual([view.closed, view.taken, view.inside], [true, 2, 2]);
    check("The list is closed, and the public data says how many came in, but not who");
  },
};
