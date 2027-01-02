// BlackBox's second contract, the one that runs a real box for a group.
import assert from "node:assert/strict";
import { codesFor, contract, hasPut, invitationCode, isUnused, lockTitle, newLinkKey, newSecret, readBox } from "../../../apps/blackbox/real/src/box.mjs";
import { readContract } from "../../../apps/blackbox/real/src/chain.mjs";
import { fill, newLock, newPair, open } from "../../../apps/blackbox/real/src/envelope.mjs";
import * as sender from "../../../apps/blackbox/real/src/send.mjs";
import { loadForPage } from "../page-sender.mjs";
import { seconds, waitUntil } from "../scenario.mjs";

export default {
  source: "apps/blackbox/contract/real-box.compact",
  // The page's own sender runs it, with the page's proving files.
  load: (provider) => loadForPage(provider, "blackbox/real", { contract, pure: {}, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, check }) {
    const link = newLinkKey(), ends = seconds() + 540, mia = await newPair(), { lock, check: keyHash, parts } = await newLock(4, 2);
    const people = ["Ana", "Ben", "Cal", "Dia"].map((name, i) => ({ name, part: parts[i], invitation: newSecret(), secret: newSecret() })), [ana, ben, cal, dia] = people;
    const box = await deploy("Ana started a box for four people. It takes two reports, and Mia reads them", [
      await lockTitle("The Friday night shift", "Mia", link), 4n, 2n, BigInt(ends), mia.public, lock, keyHash, codesFor(people.map(({ invitation }) => invitation))]);
    const view = async () => readBox(box.address, await box.read(), link, seconds()), opens = async (key = mia) => open(await view(), key);
    const joins = ({ invitation, secret }, with_ = invitation) => [{ invitation: with_, seatSecret: secret }, "join"];
    const puts = async ({ secret, part }, report) => [{ seatSecret: secret }, "put", await fill({ address: box.address, reader: mia.public, lock }, { report, part })];

    await sender.inspect(await readContract("preview", box.address), box.prover);
    check("It is this page's contract, and nobody can change it");
    for (const who of [ana, ben, cal]) await box.does(`${who.name} took a seat`, ...joins(who));
    await box.refuses("An invitation works once", "This invitation was used already", ...joins({ secret: newSecret() }, ben.invitation));
    await box.refuses("Nobody can make up an invitation", "This invitation was used already, or isn't for this box", ...joins({ secret: newSecret() }, newSecret()));
    await box.refuses("Dia has an invitation but no seat yet", "This seat isn't in the group", ...await puts(dia, "Too early"));

    await box.does("An envelope went in. Ben wrote a report, but nobody can tell", ...await puts(ben, "They chain the fire door at night."));
    await box.refuses("Ben can't put in a second one", "This seat put its envelope in already", ...await puts(ben, "Me again"));
    await box.does("Another one went in. It's empty, and looks the same", ...await puts(cal));
    assert.equal(await opens(), undefined);
    check("Mia tried her key on both. The box stayed shut, and she can't tell if there is a report in it");
    await box.does("A third one went in, with Ana's report", ...await puts(ana, "The fire exit was chained on the 12th."));
    assert.equal(await opens(await newPair()), undefined);
    assert.deepEqual((await opens()).reports.sort(), ["The fire exit was chained on the 12th.", "They chain the fire door at night."]);
    check("Mia's key opened both reports. Somebody else's key opened nothing");

    await waitUntil(ends);
    await box.refuses("After closing time nobody takes a seat", "This box is closed", ...joins(dia));
    const last = await view();
    assert.deepEqual([last.seated, last.envelopes.length, hasPut(last, ana.secret), isUnused(last, invitationCode(dia.invitation))], [3, 3, true, true]);
    check("The box is closed. The public data shows three sealed envelopes of the same size");
  },
};
