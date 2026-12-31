import { hex, nameId, organiserKey, readerDoor, readLedger, reporterState, numberFor, reportTag } from "../src/contract.mjs";
import { openCompany } from "../src/company.mjs";
import { readEmail } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { mailbox, open, seal } from "../src/seal.mjs";
import { openSimulator } from "../src/simulator.mjs";

export const secret = (number) => new Uint8Array(32).fill(number);
export const organiserSecret = secret(200);
export const DOMAIN = "harborfoods.example";
export const LEDGER = "Evening Ledger";
export const OFFICE = "Food Safety Office";
export const me = "Dana Reyes <dana.reyes@harborfoods.example>";
export const home = "dana.r@mail.example";

export const company = await openCompany(DOMAIN);
export const readerSecrets = { [LEDGER]: secret(50), [OFFICE]: secret(51) };
export const boxes = Object.fromEntries(await Promise.all(Object.entries(readerSecrets).map(async ([name, value]) => [name, await mailbox(value, "reader")])));

export async function start() {
  const contract = await openSimulator(organiserKey(organiserSecret));
  await contract.call("setCompany", { organiserSecret }, nameId(DOMAIN), toBig(company.modulus));
  for (const name of [LEDGER, OFFICE]) {
    await contract.call("addReader", { organiserSecret }, nameId(name), { door: readerDoor(readerSecrets[name]), sealKey: boxes[name].publicKey });
  }
  return contract;
}
export const state = (contract) => readLedger(contract.ledger());

/** A reporter with an email that works. */
export async function reporter(number) {
  const mine = secret(number);
  const raw = await company.sendNumber({ from: me, to: home, number: numberFor(mine) });
  return { secret: mine, raw, state: reporterState(mine, readEmail(raw)) };
}
export async function report(contract, who, { reader = LEDGER, text = "The cold room has been broken since May.", mayPublish = true, domain = DOMAIN } = {}) {
  const letter = await seal({ text }, boxes[reader].publicKey);
  await contract.call("report", who.state, nameId(domain), nameId(reader), mayPublish, letter);
  return reportTag(who.secret, nameId(reader));
}
export const find = (contract, tag) => state(contract).reports.find((entry) => hex(entry.tag) === hex(tag));
export { hex, open, seal, nameId };
