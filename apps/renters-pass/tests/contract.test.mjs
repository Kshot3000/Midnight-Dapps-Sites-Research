import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeFor, markerFor, randomBytes, randomScalar } from "../src/contract.mjs";
import { landlordKey, makeListing } from "../src/homes.mjs";
import { BENEFITS, PAYROLL, PRACTICE_COMPANIES, SCREENER, buildCompanies, employerId, renterState, signIncome, signScreening } from "../src/records.mjs";
import { packName } from "../src/words.mjs";
import { NOW, TODAY, renter, start } from "./helpers.mjs";

test("a whole application: apply, invite, introduce", async () => {
  const home = await start();
  const jordan = renter();
  await home.apply(jordan);
  const [household] = home.home().households;
  assert.deepEqual([household.people, household.covered, household.whole, household.invited], [1, 1850n, true, false]);
  await assert.rejects(home.introduce(jordan), /not invited you yet/);
  await home.invite(household.id);
  await home.introduce(jordan);
  assert.deepEqual(home.read(jordan), { name: "Jordan Ellis", contact: "555-0142" });
  // Anyone else who tries gets nonsense.
  assert.notEqual(home.read(jordan, randomScalar()).name, "Jordan Ellis");
  await assert.rejects(home.introduce(jordan), /already introduced/);
  await assert.rejects(home.withdraw(jordan), /already introduced/);
  await assert.rejects(home.invite(household.id), /already invited/);
});

test("the income rule is exact, and jobs add up", async () => {
  const home = await start();
  await assert.rejects(home.apply(renter("A", { jobs: [["Clinic", 5549]] })), /income is below/);
  await home.apply(renter("B", { jobs: [["Clinic", 5550]] }));
  await assert.rejects(home.apply(renter("C", { jobs: [] })), /income is below/);
  await home.apply(renter("D", { jobs: [["Clinic", 3000], ["Café", 1500], ["Rides", 1050]] }));
  assert.equal(home.home().households.length, 2);
  const half = await start({ rent: 1001, times: 2.5 });
  await assert.rejects(half.apply(renter("E", { jobs: [["Clinic", 2502]] })), /income is below/);
  await half.apply(renter("F", { jobs: [["Clinic", 2503]] }));
});

test("the same job can't count twice, wherever it is put", async () => {
  const home = await start();
  for (const jobs of [[["Clinic", 3000], ["clinic ", 3000]], [["Clinic", 3000], ["Café", 1], ["Clinic", 3000]], [["Café", 1], ["Clinic", 3000], ["Clinic", 3000]]]) {
    await assert.rejects(home.apply(renter("A", { jobs })), /same job/);
  }
});

test("only evictions inside the landlord's window count", async () => {
  const home = await start({ clearYears: 3 });
  await assert.rejects(home.apply(renter("A", { lastFiled: "2025-02-01" })), /shows an eviction/);
  await assert.rejects(home.apply(renter("B", { lastFiled: "2023-12-31" })), /shows an eviction/);
  await home.apply(renter("C", { lastFiled: "2023-12-30" }));
  await home.apply(renter("D"));
});

test("records must be fresh", async () => {
  const home = await start({ freshDays: 60 });
  await assert.rejects(home.apply(renter("A", { signedOn: "2026-10-31" })), /screening record is too old/);
  await home.apply(renter("B", { signedOn: "2026-11-01" }));
  const mixed = { ...renter("C", { pass: randomBytes() }) };
  mixed.incomes = [signIncome(PAYROLL, { badge: badgeFor(mixed.pass), person: mixed.person, employer: "Clinic", monthly: 9000, signedOn: "2026-10-31" })];
  await assert.rejects(home.apply(mixed), /income record is too old/);
});

test("a record can't be edited, borrowed or signed by just anyone", async () => {
  const home = await start();
  const jordan = renter("Jordan Ellis", { jobs: [["Clinic", 2000]] });
  const rich = renter("Riley Rich", { jobs: [["Bank", 20_000]] });
  const refuse = (who, reason) => assert.rejects(home.apply(who), reason);
  await refuse({ ...jordan, incomes: [{ ...jordan.incomes[0], monthly: 9000n }] }, /income record was not signed for you/);
  await refuse({ ...jordan, incomes: rich.incomes }, /income record was not signed for you/);
  await refuse({ ...rich, screening: jordan.screening }, /screening record was not signed for you/);
  await refuse({ ...rich, screening: { ...renter("Riley Rich", { pass: rich.pass, lastFiled: "2026-05-01" }).screening, lastFiled: 0n } }, /screening record was not signed for you/);
  // The same pass with a friend's name on the payslip.
  const friend = { badge: badgeFor(jordan.pass), person: rich.person, employer: "Bank", monthly: 20_000, signedOn: TODAY };
  await refuse({ ...jordan, incomes: [signIncome(PAYROLL, friend)] }, /income record was not signed for you/);
  // Somebody with the same name but another birthday.
  await refuse({ ...jordan, incomes: [signIncome(PAYROLL, { ...friend, person: { ...jordan.person, born: "1970-01-02" } })] }, /income record was not signed for you/);
  const fake = { secret: 12345n, key: landlordKey(12345n) };
  await refuse({ ...jordan, incomes: [signIncome(fake, { ...friend, person: jordan.person })] }, /income record was not signed for you/);
  // A screening company can't vouch for income, nor a payroll company for evictions.
  await refuse({ ...jordan, incomes: [signIncome(SCREENER, { ...friend, person: jordan.person })] }, /income record was not signed for you/);
  await refuse({ ...rich, screening: signScreening(PAYROLL, { badge: badgeFor(rich.pass), person: rich.person, signedOn: TODAY }) }, /screening record was not signed for you/);
  await home.apply({ ...jordan, incomes: [...jordan.incomes, signIncome(BENEFITS, { ...friend, person: jordan.person, employer: "State", monthly: 3550 })] });
});

test("a landlord's own list of companies decides", async () => {
  const others = buildCompanies([SCREENER, { ...BENEFITS }]);
  const home = await start({ companies: others.root });
  await assert.rejects(home.apply(renter()), /not signed for you by a listed company/);
  const who = renter();
  await assert.rejects(home.chain.call("apply", renterState(who, others), home.id, 1850n), /income record was not signed/);
});

test("roommates cover the rent together and see nothing of each other's pay", async () => {
  const home = await start({ rent: 3300 });
  const household = randomBytes();
  const [ana, ben, cho, dan] = [["Ana", 3300], ["Ben", 3301], ["Cho", 4000], ["Dan", 9000]].map(([name, pay]) => renter(name, { jobs: [[`${name}'s job`, pay]], household }));
  await home.apply(ana, 1100);
  const [first] = home.home().households;
  assert.deepEqual([first.people, first.covered, first.whole], [1, 1100n, false]);
  await assert.rejects(home.invite(first.id), /does not cover the whole rent/);
  await assert.rejects(home.apply(ben, 1101), /income is below/);
  await home.apply(ben, 1100);
  await assert.rejects(home.apply(dan, 1101), /more than the rent/);
  await home.apply(cho, 1100);
  const [all] = home.home().households;
  assert.deepEqual([home.home().households.length, all.people, all.whole], [1, 3, true]);
  await home.invite(all.id);
  for (const who of [ana, ben, cho]) await home.introduce(who);
  assert.deepEqual([ana, ben, cho].map((who) => home.read(who).name), ["Ana", "Ben", "Cho"]);
});

test("an application can be taken back", async () => {
  const home = await start({ rent: 2000 });
  const household = randomBytes();
  const ana = renter("Ana", { household }), ben = renter("Ben", { household });
  await home.apply(ana, 1000); await home.apply(ben, 1000);
  await home.withdraw(ana);
  assert.deepEqual(home.home().households.map(({ people, covered }) => [people, covered]), [[1, 1000n]]);
  await home.withdraw(ben);
  assert.equal(home.home().households.length, 0);
  await assert.rejects(home.withdraw(ben), /have not applied/);
  await home.apply(ana, 1000);
});

test("one application each, on time, to a real listing", async () => {
  const home = await start();
  const jordan = renter();
  await assert.rejects(home.apply(jordan, 0), /share of the rent is missing/);
  await assert.rejects(home.apply(jordan, 1850, { listing: 5n }), /no such listing/);
  await assert.rejects(home.apply(jordan, 1851), /more than the rent|income is below/);
  await home.apply(jordan);
  await assert.rejects(home.apply({ ...jordan, household: randomBytes() }), /already applied/);
  home.chain.clock.now = NOW + 86_400;
  await assert.rejects(home.apply(renter("Late")), /has closed/);
});

test("the name in an introduction is the name on the records", async () => {
  const home = await start();
  const jordan = renter();
  await home.apply(jordan);
  await home.invite(home.home().households[0].id);
  await assert.rejects(home.introduce(jordan, { person: { name: packName("Somebody Else"), born: renterState(jordan, PRACTICE_COMPANIES).person.born } }), /not the name on your records/);
  await assert.rejects(home.introduce({ ...jordan, pass: randomBytes() }), /have not applied/);
});

test("only the landlord can list under their key and invite", async () => {
  const home = await start();
  const stranger = randomScalar();
  await home.apply(renter());
  const [{ id }] = home.home().households;
  await assert.rejects(home.invite(id, stranger), /not this landlord's key/);
  await assert.rejects(home.invite(7n), /no such household/);
  await assert.rejects(home.list(), /already listed/);
  const other = (over) => ({ ...home.listing, home: randomBytes(), ...over });
  await assert.rejects(home.list(other(), stranger), /not this landlord's key/);
  await assert.rejects(home.list(other({ rent: 0n })), /rent is missing/);
  await assert.rejects(home.list(other({ times: 9n })), /at least the rent/);
  await assert.rejects(home.list(other({ closes: BigInt(NOW) })), /closing date has passed/);
});

test("the public record holds nothing about the renter, and homes can't be linked", async () => {
  const home = await start();
  const jordan = renter("Jordan Ellis", { jobs: [["Harbor Clinic", 6123]], lastFiled: "2019-03-04" });
  await home.apply(jordan);
  const state = home.chain.ledger();
  const text = JSON.stringify([[...state.households], [...state.applications]], (_, value) => (typeof value === "bigint" ? value.toString() : value));
  for (const secret of [6123n, employerId("Harbor Clinic"), packName("Jordan Ellis"), badgeFor(jordan.pass), jordan.screening.lastFiled, renterState(jordan, PRACTICE_COMPANIES).person.born]) {
    assert.ok(!new RegExp(`"${secret}"`).test(text));
  }
  const next = makeListing({ advert: "Another", landlord: landlordKey(home.landlord), rent: 1500, companies: PRACTICE_COMPANIES.root, now: NOW, closes: NOW + 99 });
  const id = await home.list(next);
  await home.chain.call("apply", renterState(jordan, PRACTICE_COMPANIES), id, 1500n);
  const [a, b] = [...state.applications, ...home.chain.ledger().applications].slice(-2).map(([marker, { household, who }]) => [marker, household, who]);
  assert.ok(a.every((value) => !b.includes(value)));
  assert.notEqual(markerFor(jordan.pass, home.id), markerFor(jordan.pass, id));
});
