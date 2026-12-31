// The practice world: a made-up company, its mail server, one newspaper and the
// real contract, all in this page's memory.
import { nameId, newSecret, numberFor, organiserKey, readerDoor, readLedger, reporterState, reportTag, hex } from "./contract.mjs";
import { openCompany } from "./company.mjs";
import { LONGEST, readEmail, SIZES, subjectLength } from "./email.mjs";
import { toBig } from "./rsa.mjs";
import { fromBase64, keyOf, mailbox, open, openWith, seal, toBase64 } from "./seal.mjs";
import { openSimulator } from "./simulator.mjs";

export const COMPANY = "harborfoods.example";
export const READER = "The Evening Ledger";
export const YOU = { name: "Dana Reyes", work: "dana.reyes@harborfoods.example", home: "dana.r@mail.example" };
const from = `${YOU.name} <${YOU.work}>`;

export async function openPractice() {
  const [organiserSecret, readerSecret, secret] = [newSecret(), newSecret(), newSecret()];
  const [company, contract, readerBox, yourBox] = await Promise.all([
    openCompany(COMPANY), openSimulator(organiserKey(organiserSecret)), mailbox(readerSecret, "reader"), mailbox(secret, READER),
  ]);
  await contract.call("setCompany", { organiserSecret }, nameId(COMPANY), toBig(company.modulus));
  await contract.call("addReader", { organiserSecret }, nameId(READER), { door: readerDoor(readerSecret), sealKey: readerBox.publicKey });

  const number = numberFor(secret);
  const email = readEmail(await company.sendNumber({ from, to: YOU.home, number }));
  const tag = reportTag(secret, nameId(READER));
  const found = () => readLedger(contract.ledger()).reports.find((entry) => hex(entry.tag) === hex(tag));
  const report = (state, text, mayPublish = true) => seal({ text, answerTo: toBase64(yourBox.publicKey) }, readerBox.publicKey)
    .then((letter) => contract.call("report", state, nameId(COMPANY), nameId(READER), mayPublish, letter));

  return {
    email, number, tag, found,
    send: (text, mayPublish) => report(reporterState(secret, email), text, mayPublish),
    add: async (text) => contract.call("followUp", { reporterSecret: secret }, nameId(READER), await seal({ text }, readerBox.publicKey)),
    answer: async (text) => {
      const { answerTo } = await open(found().messages[0].letter, readerBox);
      return contract.call("reply", { readerSecret }, tag, await seal({ text }, fromBase64(answerTo)));
    },
    publish: async () => contract.call("publish", { readerSecret }, tag, await keyOf(found().messages[0].letter, readerBox)),
    published: async () => { const { key, messages } = found() ?? {}; return key && (await openWith(messages[0].letter, key)).text; },
    /** The letters on both desks. Each side can open what the other sent and remembers its own. */
    letters: () => Promise.all((found()?.messages ?? []).map(async ({ fromReader, letter }) => ({
      fromReader, text: (await open(letter, fromReader ? yourBox : readerBox)).text,
    }))),
    /** Four people who shouldn't get in, each with a real signed email. Resolves only if the contract lets one in. */
    async cheat(kind) {
      const theirs = newSecret();
      const wanted = numberFor(theirs);
      const forced = (mail, inSubject) => ({ ...placed(mail, inSubject), signature: toBig(mail.signature) });
      if (kind === "customer") {
        const order = numberFor(newSecret());
        const mail = readEmail(await company.sendNumber({ from: `Harbor Foods <orders@${COMPANY}>`, to: "customer@mail.example", number: order }));
        return report({ reporterSecret: theirs, email: forced(mail, order) }, "Let me in");
      }
      if (kind === "answered") {
        const subject = `Re: Order ${wanted}`;
        const earlier = readEmail(await company.send({ from, to: "outsider@mail.example", subject }));
        const mail = readEmail(await company.send({ from, to: "outsider@mail.example", subject: subject.padEnd(subjectLength(earlier, subject.length), ".") }));
        return report({ reporterSecret: theirs, email: forced(mail, wanted) }, "Let me in");
      }
      const elsewhere = kind === "rival" ? await openCompany("other-firm.example") : company;
      const mail = readEmail(await elsewhere.sendNumber({ from: kind === "rival" ? "Sam <sam@other-firm.example>" : from, to: YOU.home, number: wanted }));
      if (kind === "edited") {
        // The same email with somebody else's number typed over the first one.
        const genuine = new TextDecoder().decode(email.signed).replace(number, wanted);
        return report({ reporterSecret: theirs, email: forced({ ...email, signed: new TextEncoder().encode(genuine) }, wanted) }, "Let me in");
      }
      return report({ reporterSecret: theirs, email: forced(mail, wanted) }, "Let me in");
    },
  };
}

// Like placeNumber, but without its own refusals, so that the contract decides.
function placed({ signed }, number) {
  const text = `\r\n${new TextDecoder().decode(signed)}`;
  const line = text.indexOf("\r\nsubject:");
  const bits = (value, length) => Array.from({ length }, (_, index) => Boolean(value >> index & 1));
  return {
    signed: [...Array.from(signed, BigInt), ...Array(LONGEST - signed.length).fill(0n)], size: BigInt(SIZES.indexOf(signed.length)),
    subjectAt: bits(line, 10), numberAt: bits(text.indexOf(number) - line - 10, 4),
  };
}
