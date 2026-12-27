import { readFileSync } from "node:fs";
import { proofInput, detailsOf, organiserKey, shopId, comparisonOf } from "../src/contract.mjs";
import { readEmail, readReceipt } from "../src/email.mjs";
import { toBig } from "../src/rsa.mjs";
import { openSimulator } from "../src/simulator.mjs";

export const demo = JSON.parse(readFileSync(new URL("../data/demo.json", import.meta.url), "utf8"));
export const secret = (number) => new Uint8Array(32).fill(number);
export const organiserSecret = secret(200);
export const modulusOf = (shop) => toBig(Buffer.from(shop.modulus, "base64"));

export async function load(raw, number) {
  const email = await readEmail(raw);
  const receipt = readReceipt(email);
  return { email: proofInput(email), secret: secret(number), details: detailsOf(receipt), receipt };
}

export async function start(shops = demo.shops) {
  const contract = await openSimulator(organiserKey(organiserSecret));
  for (const shop of shops) await contract.call("setShop", { organiserSecret }, shopId(shop.domain), modulusOf(shop));
  return contract;
}

export const questionFor = (shop) => comparisonOf({ shop: shop.domain, month: demo.month, ...shop });
