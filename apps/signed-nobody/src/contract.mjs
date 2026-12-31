// Everything the contract asks its caller for, and the names it uses. Shared by
// the page's practice mode, the tests, the command line tools and the testnet run.
import { pureCircuits } from "../managed/signed-nobody/contract/index.js";
import { placeNumber } from "./email.mjs";
import { reductions, toBig } from "./rsa.mjs";

export const { organiserKey, readerDoor, reportTag, numberSeed } = pureCircuits;

const TWENTY_DIGITS = 10n ** 20n;

/** The number that goes in the subject line. Only the secret's owner can tell it is theirs. */
export const numberFor = (secret) => String(numberSeed(secret) % TWENTY_DIGITS).padStart(20, "0");
export const newSecret = () => crypto.getRandomValues(new Uint8Array(32));

/** A domain or a reader's name as the contract stores it. */
export function nameId(name) {
  const bytes = new TextEncoder().encode(name);
  if (!bytes.length || bytes.length > 32) throw new Error("A name must be 1 to 32 bytes long.");
  const id = new Uint8Array(32);
  id.set(bytes);
  return id;
}
export const idName = (id) => new TextDecoder().decode(id).replace(/\0+$/, "");
export const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Private state of a reporter. Nothing in it leaves the device. */
export const reporterState = (secret, email) => ({ reporterSecret: secret, ...(email && { email: placeNumber({ ...email, signature: toBig(email.signature) }, numberFor(secret)) }) });

const from = (name, what) => ({ privateState }) => {
  if (privateState[name] === undefined) throw new Error(`${what} is missing.`);
  return [privateState, privateState[name]];
};

/** Private state: { organiserSecret?, readerSecret?, reporterSecret?, email? } */
export const witnesses = {
  organiserSecret: from("organiserSecret", "The organiser's secret"),
  readerSecret: from("readerSecret", "The reader's secret"),
  reporterSecret: from("reporterSecret", "Your secret"),
  email: from("email", "The email"),
  reductions: ({ privateState }, modulus, signature) => [privateState, reductions(signature, modulus)],
  numberParts: ({ privateState }, seed) => [privateState, seed / TWENTY_DIGITS],
};

/** The public state as plain values, for showing. Messages are oldest first. */
export function readLedger(state) {
  return {
    companies: [...state.companies].map(([id]) => idName(id)),
    readers: [...state.readers].map(([id, { sealKey }]) => ({ name: idName(id), sealKey })),
    reports: [...state.reports].map(([tag, { company, reader, mayPublish }]) => ({
      tag, company: idName(company), reader: idName(reader), mayPublish,
      messages: [...state.messages.lookup(tag)].map(({ fromReader, letter }) => ({ fromReader, letter })).reverse(),
      key: state.published.member(tag) ? state.published.lookup(tag) : undefined,
    })),
  };
}
