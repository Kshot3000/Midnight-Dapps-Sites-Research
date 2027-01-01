// Ways to cheat a group. Each one runs on a fresh copy of the real contract.
import { inviteKey, newSeat, randomBytes } from "./contract.mjs";
import { explain } from "./reasons.mjs";
import { openSimulator } from "./simulator.mjs";

async function group(pays, adding = pays.length) {
  const contract = await openSimulator();
  const id = randomBytes(), opener = randomBytes(), invite = randomBytes();
  await contract.call("openGroup", { opener }, id, inviteKey(invite), 1_000n, 5_000_000n);
  const people = pays.map((pay) => ({ invite, seat: newSeat(pay) }));
  for (const person of people) await contract.call("join", person, id);
  await contract.call("closeSeats", { opener }, id);
  for (let number = 0; number < adding; number++) await contract.call("addPay", people[number], id, BigInt(number));
  return { people, invite, do: (circuit, person, ...args) => contract.call(circuit, person, id, ...args) };
}
const sum = (pays) => BigInt(pays.reduce((a, b) => a + b));

export const TRICKS = {
  early: { refusal: /Not everyone has added/, words: "The total stays shut until every envelope is in.", async run() {
    const world = await group([62_000, 71_500, 58_400], 2);
    await world.do("openTotal", {}, sum([62_000, 71_500]));
  } },
  inflate: { refusal: /not the pay you sealed/, words: "You sealed 58,000, so only 58,000 goes in.", async run() {
    const world = await group([58_000, 71_500, 62_000], 0);
    const [{ seat, ...rest }] = world.people;
    await world.do("addPay", { ...rest, seat: { ...seat, pay: 580_000n } }, 0n);
  } },
  invent: { refusal: /not the total/, words: "The locks only cancel out for the real total.", async run() {
    const world = await group([62_000, 71_500, 58_400]);
    await world.do("openTotal", {}, sum([62_000, 71_500, 58_400]) - 30_000n);
  } },
  poor: { refusal: /not that far below/, words: "71,500 isn’t under the average, and the proof has to use your real pay.", async run() {
    const world = await group([62_000, 71_500, 58_400]);
    await world.do("openTotal", {}, sum([62_000, 71_500, 58_400]));
    await world.do("speakUp", world.people[1], 0n);
  } },
  twice: { refusal: /already spoken up/, words: "One voice each. It knows you’ve spoken, and still not who you are.", async run() {
    const world = await group([62_000, 71_500, 58_400]);
    await world.do("openTotal", {}, sum([62_000, 71_500, 58_400]));
    await world.do("speakUp", world.people[2], 0n);
    await world.do("speakUp", world.people[2], 0n);
  } },
  fake: { refusal: /closed to new people/, words: "Once the list is closed, nobody else gets in.", async run() {
    const world = await group([62_000, 71_500, 58_400], 0);
    await world.do("join", { invite: world.invite, seat: newSeat(5_000_000) });
  } },
};

export async function attempt({ run, refusal, words }) {
  try { await run(); } catch (error) {
    return refusal.test(error?.message) ? { refused: true, words } : { refused: false, words: explain(error) };
  }
  return { refused: false, words: "The contract let it through." };
}

for (const card of document.querySelectorAll("[data-trick]")) {
  const button = card.querySelector("button");
  button.addEventListener("click", async () => {
    button.disabled = true;
    const { refused, words } = await attempt(TRICKS[card.dataset.trick]);
    card.querySelector(".verdict").textContent = refused ? "Refused" : "Went wrong";
    card.querySelector(".outcome").textContent = words;
    card.classList.remove("tried");
    void card.offsetWidth; // so the stamp comes down again
    card.classList.add("tried");
    button.disabled = false;
  });
}
