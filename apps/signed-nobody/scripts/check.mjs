// Says whether an email can be proven: npm run check -- mail.eml [secret.json]
import { readFile } from "node:fs/promises";
import { numberFor, reporterState } from "../src/contract.mjs";
import { missing, readEmail } from "../src/email.mjs";

const [file, secretFile] = process.argv.slice(2);
if (!file) throw new Error("Name the email file: npm run check -- mail.eml");
const email = readEmail(await readFile(file, "utf8"));
const short = missing(email.signed.length);
console.log(`Signed by ${email.company} (key "${email.selector}"), ${email.signed.length} signed bytes.`);
console.log(short ? `The subject has to be ${short} letters longer.` : "The size fits.");
if (secretFile && !short) {
  const secret = Uint8Array.from(Buffer.from(JSON.parse(await readFile(secretFile, "utf8")).secret, "hex"));
  reporterState(secret, email);
  console.log(`Your number ${numberFor(secret)} is in the subject. This email is ready.`);
}
