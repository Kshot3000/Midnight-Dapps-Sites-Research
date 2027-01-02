// NightWard's second contract, the one where a real group says what may be done with their data.
import assert from "node:assert/strict";
import { readContract } from "../../../apps/nightward/src/chain.mjs";
import * as sender from "../../../apps/nightward/src/send.mjs";
import { answerOf, codesFor, contract, dataCode, lockAbout, newLinkKey, newSecret, readStudy, shortCode } from "../../../apps/nightward/src/study.mjs";
import { loadForPage } from "../page-sender.mjs";
import { seconds, waitUntil } from "../scenario.mjs";

const AI = "Train an AI on the scans", SHARE = "Share them with other hospitals";

export default {
  source: "apps/nightward/contract/real-consent.compact",
  // The page's own sender runs it, with the page's proving files.
  load: (provider) => loadForPage(provider, "nightward", { contract, pure: {}, sender, read: (address) => readContract("preview", address) }),

  async run({ deploy, check }) {
    const link = newLinkKey(), ends = seconds() + 420, people = ["Ben", "Cleo", "Dev"].map((name) => ({ name, invitation: newSecret(), secret: newSecret() })), [ben, cleo, dev] = people;
    const study = await deploy("Ada asked three people what she may do with their scans", [await lockAbout({ title: "Sleep and heart scans", uses: [AI, SHARE] }, link), 3n, BigInt(ends), codesFor(people.map(({ invitation }) => invitation))]);
    const view = async () => readStudy(await study.read(), { address: study.address, link }, seconds());
    const joins = ({ invitation, secret }, with_ = invitation) => [{ invitation: with_, seatSecret: secret }, "join"];
    const answers = ({ secret }, ...yes) => [{ seatSecret: secret }, "answer", Array.from({ length: 4 }, (_, i) => Boolean(yes[i]))];
    // What somebody at the lab reads when they type the code from a scan.
    const allowed = async ({ secret }) => { const { uses, answers: all } = await view(), code = await shortCode(study.address, dataCode(secret)); return uses.filter((_, i) => all.find((each) => each.code === code)?.yes[i]); };

    await sender.inspect(await readContract("preview", study.address), study.prover);
    check("It is this page's contract, and nobody can change it");
    await study.does("Ben swapped his invitation for a code", ...joins(ben));
    await study.does("Cleo swapped hers", ...joins(cleo));
    await study.refuses("An invitation works once", "This invitation was used already", ...joins({ secret: newSecret() }, ben.invitation));
    await study.refuses("Nobody can make up an invitation", "This invitation was used already, or isn't for this study", ...joins({ secret: newSecret() }, newSecret()));
    await study.refuses("Dev was asked but has no code yet", "This seat isn't in the study", ...answers(dev, true, true));

    await study.does("Somebody said yes to both uses. It was Ben, but Ada can't tell", ...answers(ben, true, true));
    await study.does("Somebody said yes to the AI and no to sharing", ...answers(cleo, true, false));
    assert.deepEqual([await allowed(ben), await allowed(cleo), await allowed(dev)], [[AI, SHARE], [AI], []]);
    check("The lab looks up each code and reads the right answer");
    await study.does("Ben took it all back", ...answers(ben));
    const now = await view();
    assert.deepEqual([await allowed(ben), await allowed(cleo), now.answers.length, answerOf(now, ben.secret)?.some(Boolean)], [[], [AI], 2, false]);
    check("His code says no now. Cleo's answer is the same as before");

    await waitUntil(ends);
    await study.refuses("After the study nobody can say yes any more", "This study is over", ...answers(ben, true, true));
    const last = await view();
    assert.deepEqual([last.over, last.taken, last.answers.length, last.said], [true, 2, 2, 3]);
    check("The study is over. The public data shows two codes with their answers, and no names");
  },
};
