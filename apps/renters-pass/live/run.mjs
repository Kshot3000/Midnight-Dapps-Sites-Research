// Renter's Pass on a real node with real proofs: homes are posted, renters
// qualify without showing their pay, landlords invite, renters introduce
// themselves. It uses the same code as the page. Everyone in it is made up.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { lastTransaction, readContract, waitFor } from "../src/chain.mjs";
import { listingId, markerFor, randomBytes, randomScalar } from "../src/contract.mjs";
import { landlordKey, makeListing, readHome, readIntroduction } from "../src/homes.mjs";
import { makeRenter, stateOf } from "../src/practice.mjs";
import { PRACTICE_COMPANIES } from "../src/records.mjs";
import { CIRCUITS, call, deploy } from "../src/testnet.mjs";
import { environment, openWallet } from "./network.mjs";
import { patient } from "./patient.mjs";
import { keys, openProver } from "./prover.mjs";

const network = environment.networkId;
const yearsAgo = (years) => { const day = new Date(); day.setUTCFullYear(day.getUTCFullYear() - years); return day.toISOString().slice(0, 10); };

export async function run({ api: wallet }) {
  const api = patient(wallet);
  const prover = openProver();
  const steps = [];
  let address;
  const save = () => writeFile(new URL(`./last-run-${network}.json`, import.meta.url), `${JSON.stringify({ network, date: new Date().toISOString(), address, steps }, null, 2)}\n`);
  const note = async (entry) => { steps.push(entry); console.log(`✓ ${entry.step}${entry.seconds ? ` (${entry.seconds} s)` : ""}`); await save(); };
  const step = async (text, circuit, privateState, args, happened) => {
    const started = Date.now();
    await call({ api, network, address, circuit, privateState, args, prover });
    const ledger = await waitFor(network, address, happened, { seconds: 300 });
    await note({ step: text, seconds: Math.round((Date.now() - started) / 1000), tx: await lastTransaction(network, address) });
    return ledger;
  };
  const refuse = async (text, circuit, privateState, args, reason) => {
    await assert.rejects(call({ api: undefined, network, address, circuit, privateState, args, prover }), reason);
    await note({ step: text });
  };

  const started = Date.now();
  const verifierKeys = Object.fromEntries(await Promise.all(CIRCUITS.map(async (circuit) => [circuit, (await keys.lookupKey(circuit)).verifierKey])));
  address = await deploy({ api, network, verifierKeys });
  await waitFor(network, address, () => true, { seconds: 300 });
  const { state } = await readContract(network, address);
  assert.deepEqual([state.maintenanceAuthority.committee.length, state.maintenanceAuthority.threshold], [0, 1]);
  await note({ step: "contract made, with nobody able to change its rules", seconds: Math.round((Date.now() - started) / 1000), tx: await lastTransaction(network, address) });
  console.log(address);

  const now = Math.floor(Date.now() / 1000);
  const post = async (advert, rent) => {
    const landlord = randomScalar();
    const listing = makeListing({ advert, landlord: landlordKey(landlord), rent, companies: PRACTICE_COMPANIES.root, now, closes: now + 30 * 86_400 });
    const id = listingId(listing);
    await step(`posted: ${advert}, $${rent} a month`, "list", { landlord }, [listing], (ledger) => ledger.listings.member(id));
    return { id, landlord };
  };
  const flat = await post("One-bedroom on Quay Road", 1850);
  const house = await post("Three-bedroom on Mill Lane", 3300);
  const apply = (text, who, home, share) => step(text, "apply", stateOf(who), [home.id, BigInt(share)], (ledger) => ledger.applications.member(markerFor(who.pass, home.id)));
  const introduce = (text, who, home) => step(text, "introduce", stateOf(who), [home.id], (ledger) => ledger.introductions.member(markerFor(who.pass, home.id)));
  const invite = async (text, home, people) => {
    const { households } = readHome((await readContract(network, address)).ledger, home.id);
    const { id } = households.find((household) => household.people === people && household.whole);
    await step(text, "invite", { landlord: home.landlord }, [id], (ledger) => ledger.households.lookup(id).invited);
  };
  const names = (ledger, home) => readHome(ledger, home.id).households.flatMap(({ members }) => members).filter(({ introduction }) => introduction).map((member) => readIntroduction(member, home.landlord).name).sort();

  const jordan = makeRenter({ name: "Jordan Ellis", jobs: [{ employer: "Harbor Clinic", monthly: 4100 }, { employer: "Night Owl Café", monthly: 1800 }], lastFiled: yearsAgo(7), contact: "555-0142" });
  const args = [flat.id, 1850n];
  await refuse("refused: earns $1 too little", "apply", stateOf(makeRenter({ name: "A", jobs: [{ employer: "X", monthly: 5549 }] })), args, /income is below/);
  await refuse("refused: evicted last year", "apply", stateOf(makeRenter({ name: "B", jobs: [{ employer: "X", monthly: 9000 }], lastFiled: yearsAgo(1) })), args, /shows an eviction/);
  await refuse("refused: a payslip changed after it was signed", "apply", stateOf({ ...jordan, incomes: [{ ...jordan.incomes[0], monthly: 9000n }] }), args, /not signed for you/);
  await apply("a renter with two jobs and an eviction from 7 years ago qualified", jordan, flat, 1850);
  await refuse("refused: applying twice", "apply", stateOf(jordan), args, /already applied/);
  await refuse("refused: introducing yourself before an invitation", "introduce", stateOf(jordan), [flat.id], /not invited you yet/);

  const other = makeRenter({ name: "Morgan Lee", jobs: [{ employer: "City Library", monthly: 7000 }] });
  await apply("a second renter qualified", other, flat, 1850);
  await step("the second renter took the application back", "withdraw", { pass: other.pass }, [flat.id], (ledger) => !ledger.applications.member(markerFor(other.pass, flat.id)));
  await invite("the landlord invited the household", flat, 1);
  assert.deepEqual(names(await introduce("the renter sent a name only this landlord can read", jordan, flat), flat), ["Jordan Ellis"]);

  const household = randomBytes();
  const friends = [["Ana Reyes", 3300], ["Ben Osei", 3650], ["Chloé Martin", 5200]].map(([name, monthly]) => makeRenter({ name, jobs: [{ employer: `${name}'s job`, monthly }], household, contact: "555-0177" }));
  for (const [i, who] of friends.entries()) await apply(`roommate ${i + 1} of 3 covered $1,100 of the rent`, who, house, 1100);
  await invite("the landlord invited the three roommates", house, 3);
  let last;
  for (const [i, who] of friends.entries()) last = await introduce(`roommate ${i + 1} introduced themselves`, who, house);
  assert.deepEqual(names(last, house), ["Ana Reyes", "Ben Osei", "Chloé Martin"]);
  return address;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wallet = await openWallet();
  await run(wallet);
  await wallet.provider.stop();
  process.exit(0);
}
