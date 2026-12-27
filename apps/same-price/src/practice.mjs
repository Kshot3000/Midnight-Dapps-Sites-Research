// The page's practice world: the real contract, run in memory, with a crowd of
// made-up people who have already added their receipts.
import demo from "../data/demo.json" with { type: "json" };
import { barFor, claimId, comparisonOf, detailsOf, organiserKey, proofInput, shopId } from "./contract.mjs";
import { readEmail, readReceipt } from "./email.mjs";
import { toBig } from "./rsa.mjs";
import { openSimulator } from "./simulator.mjs";

const random = () => crypto.getRandomValues(new Uint8Array(32));
const pause = () => new Promise((resolve) => setTimeout(resolve));

export const shops = demo.shops;
export const month = demo.month;

export async function openPerson(raw) {
  const email = await readEmail(raw);
  const receipt = readReceipt(email);
  return { email: proofInput(email), secret: random(), details: detailsOf(receipt), receipt };
}

/** One shop's contract, with everybody else's receipts added, counted and, where they paid a lot, in the claim. */
export async function openShop(shop) {
  const organiserSecret = random();
  const contract = await openSimulator(organiserKey(organiserSecret));
  const id = shopId(shop.domain);
  await contract.call("setShop", { organiserSecret }, id, toBig(Uint8Array.from(atob(shop.modulus), (letter) => letter.charCodeAt(0))));
  const crowd = [];
  for (const raw of shop.others) {
    const person = await openPerson(raw);
    await contract.call("addReceipt", person, id);
    crowd.push(person);
    await pause(); // Keeps the page responsive.
  }
  const comparison = await contract.call("openComparison", {}, comparisonOf({ ...shop, shop: shop.domain, month }));
  for (const person of crowd) await contract.call("countPrice", person, comparison, BigInt(barFor(person.details.cents, shop)));
  await pause();

  // The claim draws its line at the dearest two fifths, and needs one more person.
  const prices = crowd.map(({ receipt }) => receipt.cents).toSorted((a, b) => a - b);
  const overCents = prices[Math.floor(prices.length * .6)];
  const joiners = crowd.filter(({ receipt }) => receipt.cents > overCents);
  const claim = { comparison, overCents: BigInt(overCents), needed: BigInt(joiners.length + 1) };
  await contract.call("openClaim", {}, claim);
  for (const person of joiners) await contract.call("joinClaim", person, claimId(claim));
  return { contract, comparison, claim: claimId(claim), overCents, id };
}
