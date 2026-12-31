// Sends one report from this computer:
//   node report.mjs --contract <address> --email mail.eml --secret secret.json --reader "The Evening Ledger" --text report.txt [--may-publish]
// The email and the secret are only read here and by the proof server on this computer.
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { hex, nameId, reportTag } from "../src/contract.mjs";
import { readEmail } from "../src/email.mjs";
import { openWallet } from "./network.mjs";
import { openNode } from "./node.mjs";

const { values } = parseArgs({ options: { contract: { type: "string" }, email: { type: "string" }, secret: { type: "string" }, reader: { type: "string" }, text: { type: "string" }, "may-publish": { type: "boolean", default: false } } });
for (const name of ["contract", "email", "secret", "reader", "text"]) if (!values[name]) throw new Error(`--${name} is missing.`);

const secret = Uint8Array.from(Buffer.from(JSON.parse(await readFile(values.secret, "utf8")).secret, "hex"));
const email = readEmail(await readFile(values.email, "utf8"));
const wallet = await openWallet();
const sent = await openNode(wallet).report(values.contract, { secret, email, reader: values.reader, text: (await readFile(values.text, "utf8")).trim(), mayPublish: values["may-publish"] });
console.log(`Sent. Everyone can see that somebody at ${email.company} wrote to ${values.reader}.`);
console.log(`Report ${hex(reportTag(secret, nameId(values.reader)))}, transaction ${sent.public.txHash}`);
await wallet.provider.stop();
process.exit(0);
