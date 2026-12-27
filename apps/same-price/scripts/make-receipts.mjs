// Writes the demo's made-up shops and their signed receipts to data/demo.json.
// Each shop gets a new RSA-2048 key, signs its receipts and forgets the key,
// so nobody can sign another receipt for these shops afterwards. The contract
// layout is described in contract/same-price.compact.
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { SIGNED_BYTES } from "../src/email.mjs";

const MONTH = "2026-12";
// Prices are invented. "you" is the receipt the visitor plays with.
const shops = [
  { domain: "lantern-market.example", name: "Lantern Market", item: "OAT-MILK-32Z", label: "Oat milk, 32 oz", kind: "Groceries",
    lowCents: 380, stepCents: 8, you: 499,
    others: [399, 399, 405, 405, 412, 419, 419, 419, 425, 425, 429, 429, 435, 439, 439, 445, 449, 449, 459, 469, 489, 499, 509, 525] },
  { domain: "st-elm-hospital.example", name: "St. Elm Hospital", item: "BLOOD-TEST-A", label: "Standard blood test", kind: "Hospital bill",
    lowCents: 2000, stepCents: 2500, you: 41200,
    others: [3800, 4200, 4200, 5100, 6400, 6400, 7900, 8800, 9500, 11800, 14500, 14500, 18900, 23000, 28400, 31000, 38900, 41200, 45500, 48800] },
  { domain: "harbor-rentals.example", name: "Harbor Rentals", item: "RENT-1BR-APT", label: "One-bedroom rent", kind: "Rent",
    lowCents: 140000, stepCents: 2500, you: 161500,
    others: [142000, 145000, 145000, 147500, 149900, 149900, 152000, 154500, 155000, 157500, 159500, 161500, 164000, 169900, 172500, 178000] },
  { domain: "northway-auto.example", name: "Northway Auto", item: "CAR-INS-FULL", label: "Full car insurance, one month", kind: "Insurance",
    lowCents: 9000, stepCents: 700, you: 12150,
    others: [9400, 9900, 10400, 10800, 11200, 11600, 11900, 12150, 12600, 13100, 13500, 14200, 14900, 15800, 16700, 17900, 19400, 21500] },
];

const random = (length) => Array.from(randomBytes(length), (byte) => "0123456789abcdef"[byte % 16]).join("");
const dollars = (cents) => `${String(Math.floor(cents / 100)).padStart(4, "0")}.${String(cents % 100).padStart(2, "0")}`;

function receipt(shop, privateKey, cents, day) {
  const date = new Date(Date.UTC(2026, 11, day, 8 + day % 11, day * 7 % 60, day * 13 % 60));
  const number = String(10_000_000 + randomBytes(4).readUInt32BE() % 90_000_000);
  const subject = `Receipt ${number} for ${shop.item} at $${dollars(cents)} on ${MONTH}-${String(day).padStart(2, "0")}`;
  const body = `Thanks for choosing ${shop.name}.\r\n\r\n${shop.label}: $${(cents / 100).toFixed(2)}\r\n\r\nThis is a made-up receipt for a demo.\r\n`;
  const headers = { Subject: subject, Date: date.toUTCString().replace("GMT", "+0000"), From: `${shop.name} <receipts@${shop.domain}>` };
  const signing = () => `v=1; a=rsa-sha256; c=relaxed/relaxed; d=${shop.domain}; s=receipts; h=subject:date:from:x-receipt-id; bh=${createHash("sha256").update(body).digest("base64")}; b=`;
  const signed = (id) => `${Object.entries({ ...headers, "X-Receipt-Id": id }).map(([name, value]) => `${name.toLowerCase()}:${value}\r\n`).join("")}dkim-signature:${signing()}`;
  // The id is as long as it needs to be for the signed part to fill the fixed length.
  const id = random(SIGNED_BYTES - Buffer.byteLength(signed("")));
  const message = signed(id);
  if (Buffer.byteLength(message) !== SIGNED_BYTES || id.length < 8) throw new Error(`${shop.name} needs a shorter name`);
  const signature = createSign("RSA-SHA256").update(message).sign(privateKey, "base64");
  return `DKIM-Signature: ${signing().replace("; h=", ";\r\n h=").replace("; bh=", ";\r\n bh=").replace("; b=", ";\r\n b=")}${signature.replace(/.{70}(?=.)/g, "$&\r\n  ")}\r\n${
    Object.entries({ ...headers, "X-Receipt-Id": id }).map(([name, value]) => `${name}: ${value}`).join("\r\n")
  }\r\nTo: you@mail.example\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}`;
}

const demo = { month: MONTH, shops: shops.map(({ you, others, ...shop }) => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const { n } = publicKey.export({ format: "jwk" });
  return {
    ...shop,
    modulus: Buffer.from(n, "base64url").toString("base64"),
    dns: `v=DKIM1; k=rsa; p=${publicKey.export({ format: "der", type: "spki" }).toString("base64")}`,
    you: receipt(shop, privateKey, you, 18),
    others: others.map((cents, index) => receipt(shop, privateKey, cents, 1 + (index * 5) % 26)),
  };
}) };
await writeFile(new URL("../data/demo.json", import.meta.url), `${JSON.stringify(demo, null, 1)}\n`);
console.log(demo.shops.map(({ name, others }) => `${name}: ${others.length + 1} receipts`).join("\n"));
