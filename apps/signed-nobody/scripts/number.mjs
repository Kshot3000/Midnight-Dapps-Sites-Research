// Makes a secret and the number that goes in the subject line:
//   npm run number -- secret.json [an earlier email from the same address.eml]
import { readFile, writeFile } from "node:fs/promises";
import { hex, newSecret, numberFor } from "../src/contract.mjs";
import { readEmail, subjectLength, subjectOf } from "../src/email.mjs";

const [file, earlier] = process.argv.slice(2);
if (!file) throw new Error("Say where to keep the secret: npm run number -- secret.json");
const secret = newSecret();
await writeFile(file, `${JSON.stringify({ secret: hex(secret) })}\n`, { flag: "wx", mode: 0o600 });
const number = numberFor(secret);
console.log(`Your number is ${number}. The secret is in ${file}. Keep it, it is the only way to read answers.`);
console.log(`Subject for the email: ${subjectOf(number, earlier ? subjectLength(readEmail(await readFile(earlier, "utf8"))) : 70)}`);
if (!earlier) console.log("The length may be off. Give an email you already sent between the same two addresses to get it right the first time.");
