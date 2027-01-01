// Your payslip, the landlord's question and the envelope between them, on the compiled contract.
import { openSimulator } from "./browser-simulator.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const pause = (time) => new Promise((resolve) => setTimeout(resolve, still.matches ? 0 : time));
const reason = (error) => String(error?.message ?? error);
const number = (value) => Number(value).toLocaleString("en-US");
const months = (value) => `${value} ${Number(value) === 1 ? "month" : "months"}`;
const FACTS = {
  salary: { low: 20_000, high: 200_000, step: 1000, start: 50_000, asks: "Do you earn at least", over: "Earns", show: number },
  tenure: { low: 1, high: 120, step: 1, start: 24, asks: "Have you been there at least", over: "There", show: months },
};
const fact = () => document.querySelector('[name="fact"]:checked').value;

let office, signed, busy = true;
// What a landlord could conclude from the answers so far.
let known = {};

function draw() {
  const kind = FACTS[fact()], minimum = $("minimum").value;
  $("salary-out").textContent = number($("salary").value);
  $("months-out").textContent = months($("months").value);
  $("slip-salary").textContent = `Yearly pay ${$("salary-out").textContent}`;
  $("slip-months").textContent = `Time in the job ${$("months-out").textContent}`;
  $("asks").textContent = kind.asks;
  $("minimum-out").textContent = kind.show(minimum);
  $("slip-asks").textContent = `${kind.show(minimum)} or more?`;
  for (const input of document.querySelectorAll('#desk [type="range"]')) input.style.setProperty("--at", `${100 * (input.value - input.min) / (input.max - input.min)}%`);
  $("payslip").disabled = $("letter").disabled = busy;

  const { low = 0, high } = known[fact()] ?? {};
  const span = kind.high;
  const ruler = $("ruler");
  ruler.style.setProperty("--from", `${100 * low / span}%`);
  ruler.style.setProperty("--to", `${100 - 100 * (high ?? kind.high) / span}%`);
  ruler.classList.toggle("none", !low && !high);
  ruler.dataset.low = low ? kind.show(low) : "";
  ruler.dataset.high = high ? kind.show(high) : "";
  const verb = fact() === "salary" ? "earn" : "have been there";
  $("guess").textContent = low && high ? `You ${verb} ${kind.show(low)} or more, and probably less than ${kind.show(high)}.`
    : low ? `You ${verb} ${kind.show(low)} or more.`
    : high ? `You didn’t answer, so you probably ${verb} less than ${kind.show(high)}.` : "Nothing yet.";
}

function open() { $("envelope").classList.remove("sent", "yes", "no", "filling"); $("status").textContent = ""; }

$("desk").addEventListener("input", ({ target }) => {
  if (target.name === "fact") {
    const kind = FACTS[fact()];
    Object.assign($("minimum"), { min: kind.low, max: kind.high, step: kind.step, value: kind.start });
  }
  if (target.id === "salary" || target.id === "months") { signed = undefined; known = {}; }
  open();
  draw();
});

$("desk").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  open();
  draw();
  const asked = fact(), minimum = Number($("minimum").value), kind = FACTS[asked];
  const envelope = $("envelope");
  if (envelope.getBoundingClientRect().bottom > innerHeight) envelope.scrollIntoView({ block: "center", behavior: still.matches ? "auto" : "smooth" });
  let met = false, text;
  try {
    // A changed payslip is a new one, so the employer has to sign it first.
    if (!signed) { await office.hire("you", { salary: $("salary").value, tenureMonths: $("months").value }); signed = true; }
    await office.ask(asked, minimum);
    await office.present("you");
    met = office.snapshot().request.answered;
    if (!met) throw new Error("The landlord’s question was not answered.");
    text = "Sent. The landlord sees one word, and the rest stays in the envelope.";
    known[asked] = { ...known[asked], low: Math.max(known[asked]?.low ?? 0, minimum) };
  } catch (error) {
    if (/does not meet the threshold/.test(reason(error))) {
      text = "The contract won’t say yes, so nothing was sent. The landlord only notices that no answer came.";
      known[asked] = { ...known[asked], high: Math.min(known[asked]?.high ?? Infinity, minimum) };
    } else text = reason(error);
  }
  envelope.classList.add("filling", met ? "yes" : "no");
  await pause(900);
  if (met) envelope.classList.add("sent");
  await pause(600);
  $("status").textContent = text;
  busy = false;
  draw();
});

// ---- Ways to fool the landlord, each on a fresh contract ------------------------------------------

async function landlord(name) {
  const fresh = await openSimulator();
  await fresh.issue(name);
  await fresh.newRequest("salary");
  return fresh;
}
const refused = async (work, pattern) => {
  try { await work(); } catch (error) { if (pattern.test(reason(error))) return; throw error; }
  throw new Error("The contract let it through.");
};
const CHEATS = {
  raise: { words: "The employer signed 42,000. Any other number is a different payslip.", run: async () => { const o = await landlord("bob"); await refused(() => o.presentRaise("bob", 90_000), /Path does not match/); } },
  easier: { stamp: "Wrong question", words: "It counts as an answer to another question. The landlord’s own one is still open.", run: async () => { const o = await landlord("bob"); await o.presentLowerMinimum("bob"); if (o.snapshot().request.answered) throw new Error("The landlord was fooled."); } },
  boss: { words: "Knowing her pay isn’t enough. Only a secret on Alice’s own device can answer.", run: async () => { const o = await landlord("alice"); await o.answerAsAliceFromIssuer(); } },
  quit: { words: "Her employer took her off the list when she left.", run: async () => { const o = await landlord("alice"); await refused(() => o.presentAfterLeaving("alice"), /not in the current active tree/); } },
  again: { words: "Each question takes one answer.", run: async () => { const o = await landlord("alice"); await o.present("alice"); await refused(() => o.present("alice"), /already been answered/); } },
  stale: { words: "Payslips go out of date. The employer has to sign a new one.", run: async () => { const o = await landlord("alice"); for (let i = 0; i <= o.expiresAtEpoch; i++) await o.advanceEpoch(); await refused(() => o.present("alice"), /has expired/); } },
};
for (const card of document.querySelectorAll("[data-cheat]")) {
  const button = card.querySelector("button"), { run, words, stamp = "Return to sender" } = CHEATS[card.dataset.cheat];
  button.addEventListener("click", async () => {
    button.disabled = true;
    card.classList.remove("came-back");
    let text = words, caught = true;
    try { await run(); } catch (error) { text = reason(error); caught = false; }
    card.querySelector(".outcome").textContent = text;
    card.querySelector(".returned b").textContent = stamp;
    void card.offsetWidth; // so the stamp lands again
    card.classList.toggle("came-back", caught);
    button.disabled = false;
  });
}

openSimulator().then((simulator) => { office = simulator; busy = false; draw(); }).catch((error) => {
  $("boot-status").textContent = `Could not start the contract simulator. ${reason(error)}`;
  $("boot-status").hidden = false;
});
draw();
