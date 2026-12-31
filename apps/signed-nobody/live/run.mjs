// The whole app on a real node with real proofs: deploy, list two made-up
// companies and three readers, send reports, answer, and publish.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { hex, nameId, newSecret, numberFor, organiserKey, readerDoor, reportTag } from "../src/contract.mjs";
import { openCompany } from "../src/company.mjs";
import { placeNumber, readEmail } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { fromBase64, keyOf, mailbox, open, openWith, seal } from "../src/seal.mjs";
import { environment, openWallet } from "./network.mjs";
import { openNode } from "./node.mjs";

const READERS = ["The Evening Ledger", "Food Safety Office", "Rail Workers Union"];
const LEDGER = READERS[0];
const OFFICE = READERS[1];

// The proof server keeps big keys in memory and can run out of it on a computer
// with 16 GB. This command, such as "docker restart proof-server", empties it.
async function freshProofServer() {
  if (!process.env.SIGNEDNOBODY_RESTART_PROOF_SERVER) return;
  execSync(process.env.SIGNEDNOBODY_RESTART_PROOF_SERVER, { stdio: "ignore" });
  for (let tries = 0; tries < 60; tries += 1) {
    if (await fetch(`${environment.proofServer}/version`).then(({ ok }) => ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("The proof server did not come back.");
}

export async function run(wallet) {
  const node = openNode(wallet);
  const steps = [];
  let address;
  const save = () => writeFile(new URL(`./last-run-${environment.networkId}.json`, import.meta.url), `${JSON.stringify({ network: environment.networkId, date: new Date().toISOString(), address, steps }, null, 2)}\n`);
  const step = async (text, work) => {
    let started = Date.now();
    let result;
    while (!result) {
      try { result = await work(); } catch (error) {
        if (!/could not balance dust/.test(`${error?.cause ?? ""}${error}`)) throw error;
        // A new wallet starts without DUST, which pays the fees, and makes it over time.
        console.log("Waiting for DUST.");
        await new Promise((resolve) => setTimeout(resolve, 60_000));
        started = Date.now();
      }
    }
    const seconds = Math.round((Date.now() - started) / 1000);
    steps.push({ step: text, seconds, tx: result?.public?.txHash ?? result?.deployTxData?.public.txHash });
    console.log(`✓ ${text} (${seconds} s)`);
    await save();
    return result;
  };
  const note = (text) => { steps.push({ step: text }); console.log(`✓ ${text}`); return save(); };
  const refuse = async (text, work, reason) => {
    await assert.rejects(work, (error) => reason.test(`${error?.cause ?? ""}${error}`));
    await note(text);
  };

  const organiserSecret = newSecret();
  const readerSecrets = Object.fromEntries(READERS.map((name) => [name, newSecret()]));
  const deployed = await step("deployed", () => node.deploy(organiserKey(organiserSecret)));
  address = deployed.deployTxData.public.contractAddress;
  console.log(address);
  // Without these nobody can add companies or answer reports later. Test network only.
  const keep = process.env.SIGNEDNOBODY_SECRETS_FILE;
  if (keep) await writeFile(keep, `${JSON.stringify({ address, organiserSecret: hex(organiserSecret), readerSecrets: Object.fromEntries(READERS.map((name) => [name, hex(readerSecrets[name])])) }, null, 2)}\n`, { mode: 0o600 });

  const organiser = await node.as(address, { organiserSecret });
  const harbor = await openCompany("harborfoods.example");
  const rail = await openCompany("northline-rail.example");
  for (const { domain, modulus } of [harbor, rail]) await step(`listed the email key of ${domain}`, () => organiser.callTx.setCompany(nameId(domain), toBig(modulus)));
  const boxes = {};
  for (const name of READERS) {
    boxes[name] = await mailbox(readerSecrets[name], "reader");
    await step(`listed ${name}`, () => organiser.callTx.addReader(nameId(name), { door: readerDoor(readerSecrets[name]), sealKey: boxes[name].publicKey }));
  }
  await refuse("somebody else can't change the lists", async () => (await node.as(address, { organiserSecret: newSecret() })).callTx.removeCompany(nameId(harbor.domain)), /Only the organiser/);

  const person = async (company, from, to) => {
    const secret = newSecret();
    const email = readEmail(await company.sendNumber({ from, to, number: numberFor(secret) }));
    return { secret, email };
  };
  const dana = await person(harbor, "Dana Reyes <dana.reyes@harborfoods.example>", "dana.r@mail.example");
  const luis = await person(harbor, "Luis Ortega <l.ortega@harborfoods.example>", "ortega.luis.1984@mail.example");
  const mika = await person(rail, "Mika Lindqvist <mika.lindqvist@northline-rail.example>", "mika@mail.example");
  const send = async (text, options) => {
    await freshProofServer();
    return step(text, () => node.report(address, options));
  };

  // People who don't work there.
  const outsider = newSecret();
  const got = readEmail(await harbor.sendNumber({ from: "Harbor Foods <orders@harborfoods.example>", to: "customer@mail.example", number: "48213907750164429318" }));
  // Past the tools' own check, so that the contract is what says no.
  const cheat = await node.as(address, { reporterSecret: outsider, email: placeNumber({ ...got, signature: toBig(got.signature) }, "48213907750164429318") });
  await refuse("a customer's email from the company is refused", () => cheat.callTx.report(nameId(harbor.domain), nameId(LEDGER), true, "x"), /belongs to somebody else/);
  const edited = readEmail(await harbor.sendNumber({ from: "Dana Reyes <dana.reyes@harborfoods.example>", to: "dana.r@mail.example", number: numberFor(outsider) }));
  edited.signed = edited.signed.with(edited.signed.length - 1, 32);
  await refuse("an email changed after it was signed is refused", () => node.report(address, { secret: outsider, email: edited, reader: LEDGER, text: "x", mayPublish: true }), /did not sign this email/);

  const cold = "The cold room at the harbor plant has been above 45°F since May. The temperature log is filled in by hand every Friday, for the whole week.";
  await send(`somebody at ${harbor.domain} reported to ${LEDGER}`, { ...dana, reader: LEDGER, text: cold, mayPublish: true });
  await send(`somebody at ${harbor.domain} reported to ${OFFICE}`, { ...dana, reader: OFFICE, text: "Please check the cold room log against the sensor data.", mayPublish: false });
  await refuse("a second report from the same email to the same reader is refused", () => node.report(address, { ...dana, reader: LEDGER, text: "again", mayPublish: true }), /already written to this reader/);
  await send(`somebody else at ${harbor.domain} reported to ${LEDGER}`, { ...luis, reader: LEDGER, text: "Friday’s truck left before the inspector had seen it.", mayPublish: false });
  const brakes = "Brake tests on the night trains are signed off before the trains reach the yard. I have seen it on eleven shifts since October.";
  await send(`somebody at ${rail.domain} reported to ${LEDGER}`, { ...mika, reader: LEDGER, text: brakes, mayPublish: true });

  // The reader's side: open, answer, publish.
  const press = await node.as(address, { readerSecret: readerSecrets[LEDGER] });
  const tagOf = ({ secret }, reader) => hex(reportTag(secret, nameId(reader)));
  const find = async (who, reader = LEDGER) => (await node.read(address)).reports.find(({ tag }) => hex(tag) === tagOf(who, reader));
  const first = await find(dana);
  const letter = await open(first.messages[0].letter, boxes[LEDGER]);
  assert.equal(letter.text, cold);
  await step(`${LEDGER} answered`, async () => press.callTx.reply(first.tag, await seal({ text: "Thank you. Is there a photo of the log?" }, fromBase64(letter.answerTo))));
  const danaBox = await mailbox(dana.secret, LEDGER);
  assert.equal((await open((await find(dana)).messages[1].letter, danaBox)).text, "Thank you. Is there a photo of the log?");
  const danaAgain = await node.as(address, { reporterSecret: dana.secret });
  await step("the first reporter wrote back", async () => danaAgain.callTx.followUp(nameId(LEDGER), await seal({ text: "Yes. I will leave a copy where your site says to." }, boxes[LEDGER].publicKey)));
  await refuse("somebody without the secret can't add to a report", async () => (await node.as(address, { reporterSecret: newSecret() })).callTx.followUp(nameId(LEDGER), "x"), /no report from you/);
  await refuse("a report kept private can't be published", async () => press.callTx.publish((await find(luis)).tag, newSecret()), /keep this private/);
  for (const [who, text] of [[dana, cold], [mika, brakes]]) {
    const { tag, messages, company } = await find(who);
    await step(`${LEDGER} published the report from ${company}`, async () => press.callTx.publish(tag, await keyOf(messages[0].letter, boxes[LEDGER])));
    const now = await find(who);
    assert.equal((await openWith(now.messages[0].letter, now.key)).text, text);
  }

  const { reports } = await node.read(address);
  assert.equal(reports.length, 4);
  assert.equal(reports.filter(({ key }) => key).length, 2);
  await note("the chain shows four reports, two of them published, and no names");
  return address;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await run(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
