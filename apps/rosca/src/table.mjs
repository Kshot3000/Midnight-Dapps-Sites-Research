// Three friends, three rounds, one pot, on the compiled contract.
import { openSimulator, LARGEST_NUMBER } from "./browser-simulator.js";
import { FACES, GRUMP, PEOPLE, POT, ROUND, TABLE, TOSSES, heap } from "./jars.mjs";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const pause = (time) => new Promise((resolve) => setTimeout(resolve, still.matches ? 0 : time));
const reason = (error) => String(error?.message ?? error);
const NAMES = Object.keys(PEOPLE), SHARE = 10;
const table = $("table");
table.innerHTML = TABLE;
const round = document.getElementById("round");
round.innerHTML = ROUND;
for (const coin of round.querySelectorAll(".toss")) { coin.style.offsetPath = `path("${TOSSES[coin.dataset.toss]}")`; coin.style.animationDelay = `${coin.dataset.toss * .32}s`; }
const jar = (name) => table.querySelector(`[data-jar="${name}"]`);

let circle, busy = true;
// paid: who has paid this round. skips: who won't. purse: what each one holds now.
let paid, skips, purse, pot, step, winner;

$("people").innerHTML = NAMES.map((name) => `<li data-person="${name}"><b>${PEOPLE[name].name}</b><span></span><button type="button" class="button" data-skip="${name}" aria-pressed="false">Don’t pay</button><button type="button" class="button" data-owed="${name}" hidden>Pay what’s owed</button></li>`).join("");

const say = (text) => { $("status").textContent = text; };
const owes = (name) => circle.snapshot().missed[name];
const list = (names) => names.map((name) => PEOPLE[name].name).join(" and ");
const face = (name, mood) => { jar(name).querySelector(".mouth").innerHTML = FACES[mood]; };

function draw() {
  const snap = circle.snapshot(), over = snap.completed || snap.closedEarly;
  for (const name of NAMES) {
    const had = snap[name] !== "Joined", missed = over ? [] : snap.missed[name], person = document.querySelector(`[data-person="${name}"]`);
    jar(name).querySelector(".tag text").textContent = purse[name];
    jar(name).querySelector(".heap").innerHTML = heap(purse[name]);
    jar(name).classList.toggle("off", skips.has(name) && !over);
    person.querySelector("span").textContent = missed.length ? `Owes for round ${missed.join(" and ")}` : paid.has(name) ? (had ? "Paid. Has had the pot" : "Paid") : had ? "Has had the pot" : "Waiting for a turn";
    const skip = person.querySelector("[data-skip]");
    skip.setAttribute("aria-pressed", String(skips.has(name)));
    skip.disabled = busy || over || paid.has(name) || step !== "pay";
    const owed = person.querySelector("[data-owed]");
    owed.hidden = !missed.length;
    owed.disabled = busy;
  }
  table.querySelector(".pot .heap").innerHTML = heap(pot, true);
  [...$("rounds").children].forEach((item, index) => {
    item.className = index + 1 < snap.round || snap.completed ? "done" : index + 1 === snap.round && !over ? "now" : "";
    if (index + 1 === snap.round && !over) item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current");
  });
  const payers = NAMES.filter((name) => !paid.has(name) && !skips.has(name));
  $("next").textContent = { pay: payers.length === 3 ? "Everyone pays 10" : payers.length ? `${list(payers)} ${payers.length === 1 ? "pays" : "pay"} 10` : "Nobody pays", draw: "Draw whose turn it is", take: winner && `Give ${PEOPLE[winner].name} the pot`, stuck: "Close the circle", over: "Play again" }[step];
  $("next").disabled = busy || (step === "pay" && !payers.length);
}

/** Coins arc from one place on the table to another. */
async function toss(from, to, count) {
  if (still.matches) return;
  const box = table.querySelector("svg").getBoundingClientRect(), unit = box.width / 900, home = table.getBoundingClientRect();
  const at = ({ x, y }) => [x * unit + box.left - home.left, y * unit + box.top - home.top];
  const [ax, ay] = at(from), [bx, by] = at(to);
  await Promise.all(Array.from({ length: count }, async (_, index) => {
    const node = document.createElement("i");
    node.className = "coin";
    table.append(node);
    const lift = Math.min(ay, by) - (90 + Math.random() * 60) * unit, spread = (Math.random() - .5) * 50 * unit;
    const path = Array.from({ length: 9 }, (_, n) => {
      const t = n / 8, y = (1 - t) ** 2 * ay + 2 * t * (1 - t) * (2 * lift - (ay + by) / 2) + t * t * by;
      return { transform: `translate(${ax + (bx - ax) * t + spread * Math.sin(Math.PI * t)}px, ${y}px) rotateX(${t * 900}deg)` };
    });
    await node.animate(path, { duration: 620, delay: index * 60, fill: "backwards" }).finished;
    node.remove();
  }));
}
const mouth = (name) => ({ x: PEOPLE[name].x, y: PEOPLE[name].y - 112 });

async function begin() {
  circle = await openSimulator();
  for (const name of NAMES) await circle.join(name);
  await circle.start();
  paid = new Set();
  skips = new Set();
  purse = { ada: 30, bo: 30, cy: 30 };
  pot = 0;
  step = "pay";
  winner = undefined;
  for (const name of NAMES) { face(name, "glad"); jar(name).classList.remove("won"); }
  $("tickets").hidden = true;
  say("Everyone puts 10 in the pot. One of them takes it all.");
}

const canEnter = (name) => circle.snapshot()[name] === "Joined" && paid.has(name) && !owes(name).length;

/** After paying: who could be drawn now? */
function ready() {
  const waiting = NAMES.filter((name) => circle.snapshot()[name] === "Joined");
  if (waiting.some(canEnter)) {
    const out = waiting.filter((name) => !canEnter(name));
    step = "draw";
    say(out.length ? `There’s ${pot} in the pot. ${list(out)} can’t be drawn, because ${out.length === 1 ? "one payment is" : "payments are"} missing.` : `There’s ${pot} in the pot. Nobody can see whose 10 is whose.`);
  } else {
    step = "stuck";
    say("Everyone still waiting has missed a payment, so nobody can be drawn. They can pay what they owe, or the circle can close.");
  }
}

const STEPS = {
  async pay() {
    const payers = NAMES.filter((name) => !paid.has(name) && !skips.has(name));
    await Promise.all(payers.map(async (name, index) => {
      await pause(index * 220);
      purse[name] -= SHARE;
      await toss(mouth(name), POT, 4);
    }));
    for (const name of payers) { await circle.contribute(name); paid.add(name); pot += SHARE; }
    ready();
  },
  async draw() {
    const waiting = NAMES.filter((name) => circle.snapshot()[name] === "Joined"), entrants = waiting.filter(canEnter);
    say("Each one picks a secret number and locks it in.");
    for (const name of entrants) {
      await circle.commitDraw(name);
      bubble(name, "•••");
      await pause(260);
    }
    // The others could still enter, so the contract makes everyone wait for an hour.
    if (entrants.length < waiting.length) { circle.waitOneWindow(); say("An hour goes by, in case the others still turn up."); await pause(900); }
    await pause(400);
    for (const name of entrants) await circle.revealDraw(name);
    await circle.draw();
    const lines = circle.drawLines();
    for (const line of lines) bubble(idOf(line.name), `${String(line.number).slice(0, 4)}…`);
    say("Now they open them, and the numbers are added up.");
    await pause(1300);
    winner = idOf(lines.find(({ won }) => won).name);
    for (const name of NAMES) bubble(name);
    showTickets(lines);
    face(winner, "won");
    jar(winner).classList.add("won");
    step = "take";
    say(entrants.length === 1 ? `${PEOPLE[winner].name} is the only one left to draw, so it’s their turn.` : `${PEOPLE[winner].name} has the highest ticket.`);
  },
  async take() {
    const name = winner, amount = pot;
    await circle.claim(name);
    pot = 0;
    draw();
    await toss(POT, mouth(name), 9);
    purse[name] += amount;
    jar(name).classList.remove("won");
    face(name, "glad");
    paid = new Set();
    winner = undefined;
    const snap = circle.snapshot();
    if (!snap.completed) {
      step = "pay";
      const left = NAMES.filter((each) => snap[each] === "Joined");
      return say(`${PEOPLE[name].name} takes home ${amount}. ${list(left)} ${left.length === 1 ? "is" : "are"} still waiting for a turn.`);
    }
    step = "over";
    for (const each of NAMES) face(each, purse[each] >= 30 ? "won" : "sad");
    say(NAMES.every((each) => purse[each] === 30) ? "Everyone had the pot once, and everyone has 30 again." : "Everyone had the pot once, but the missed payments show. Nobody can be made to pay.");
  },
  async stuck() {
    await circle.giveCloseNotice(NAMES.find((name) => paid.has(name)) ?? "ada");
    say("One of them gives notice. The others have an hour to pay up.");
    await pause(1300);
    circle.waitOneWindow();
    await circle.closeCircle();
    const back = NAMES.filter((name) => circle.snapshot().refundable[name]);
    for (const name of back) { await circle.takeRefund(name); pot -= SHARE; purse[name] += SHARE; await toss(POT, mouth(name), 3); }
    step = "over";
    for (const name of NAMES) face(name, purse[name] >= 30 ? "glad" : "sad");
    say(back.length ? `Closed. ${list(back)} got this round’s 10 back. What went into earlier pots stays with whoever had them.` : "Closed. There was nothing left to give back.");
  },
  over: begin,
};
const idOf = (label) => NAMES.find((name) => PEOPLE[name].name === label);

function bubble(name, text = "") {
  const node = table.querySelector(`[data-bubble="${name}"]`);
  node.classList.toggle("up", Boolean(text));
  if (text) node.querySelector("text").textContent = text;
}

// Tickets are 64-bit numbers. Show them on a 0 to 100 scale.
const outOf100 = (ticket) => (Number(ticket / 2n ** 40n) / 2 ** 24 * 100).toFixed(1);
function showTickets(lines) {
  $("tickets").hidden = false;
  $("ticket-list").replaceChildren(...lines.map(({ name, ticket, won }) => {
    const item = document.createElement("li"), label = document.createElement("b"), bar = document.createElement("i"), value = document.createElement("span");
    label.textContent = name;
    value.textContent = outOf100(ticket);
    bar.style.setProperty("--share", `${outOf100(ticket)}%`);
    bar.style.background = PEOPLE[idOf(name)].body;
    item.classList.toggle("won", won);
    item.append(label, bar, value);
    return item;
  }));
}

async function act(work) {
  if (busy) return;
  busy = true;
  draw();
  try { await work(); } catch (error) { say(reason(error)); }
  busy = false;
  draw();
}

$("next").addEventListener("click", () => act(async () => {
  if (step !== "take") $("tickets").hidden = true;
  await STEPS[step]();
}));
$("people").addEventListener("click", ({ target }) => {
  const { skip, owed } = target.dataset;
  if (skip && !busy) {
    if (skips.has(skip)) skips.delete(skip); else skips.add(skip);
    face(skip, skips.has(skip) ? "sad" : "glad");
    draw();
  }
  if (owed) act(async () => {
    const { round, receiver } = await circle.payMissedRound(owed);
    purse[owed] -= SHARE;
    await toss(mouth(owed), mouth(idOf(receiver)), 4);
    purse[idOf(receiver)] += SHARE;
    if (step === "draw" || step === "stuck") ready();
    say(`${PEOPLE[owed].name} pays for round ${round}. It goes to ${receiver}, whose pot was short.`);
  });
});

// ---- Ways to spoil it, each on a fresh circle ---------------------------------------------------------

async function circleOf(payers = NAMES) {
  const fresh = await openSimulator();
  for (const name of NAMES) await fresh.join(name);
  await fresh.start();
  for (const name of payers) await fresh.contribute(name);
  return fresh;
}
async function drawn(fresh, numbers = {}) {
  for (const name of NAMES) await fresh.commitDraw(name, numbers[name]);
  for (const name of NAMES) await fresh.revealDraw(name);
  await fresh.draw();
  return idOf(fresh.snapshot().receiver);
}
async function refused(work, pattern) {
  try { await work(); } catch (error) { if (pattern.test(reason(error))) return; throw error; }
  throw new Error("The contract let it through.");
}
const TRICKS = {
  async twice() {
    const fresh = await circleOf();
    await refused(() => fresh.contribute("ada"), /already contributed this round/);
    return "One payment each, every round. The contract can tell, without knowing it’s Ada.";
  },
  async biggest() {
    let wins = 0;
    for (let i = 0; i < 12; i++) if (await drawn(await circleOf(), { cy: LARGEST_NUMBER }) === "cy") wins++;
    return `Cy won ${wins} of 12. Luck alone gives about 4, because all the numbers are mixed before anyone gets a ticket.`;
  },
  async switch() {
    const fresh = await circleOf();
    for (const name of NAMES) await fresh.commitDraw(name);
    await fresh.revealDraw("ada");
    await fresh.revealDraw("bo");
    await refused(() => fresh.revealDraw("cy", 7n), /does not match its commitment/);
    return "Cy’s number was locked in before anyone showed theirs.";
  },
  async grab() {
    const fresh = await circleOf(), receiver = await drawn(fresh);
    await refused(() => fresh.claim(NAMES.find((name) => name !== receiver)), /Only that round's drawn receiver/);
    return `It was ${PEOPLE[receiver].name}’s round, so only ${PEOPLE[receiver].name} can lift it.`;
  },
  async owe() {
    const fresh = await circleOf(["ada", "cy"]);
    await refused(() => fresh.commitDraw("bo"), /missed a round and must pay/);
    return "Bo has to pay first, and can then be drawn.";
  },
  async vanish() {
    const fresh = await circleOf(), receiver = await drawn(fresh);
    fresh.waitOneWindow();
    await fresh.setPotAside();
    const snap = fresh.snapshot();
    if (snap.round !== 2 || snap.setAside[0]?.units !== 30) throw new Error("The circle did not move on.");
    return `After an hour the circle goes on without ${PEOPLE[receiver].name}. The 30 stays theirs to collect.`;
  },
};
for (const tile of document.querySelectorAll("[data-trick]")) {
  const button = tile.querySelector("button");
  tile.querySelector(".grump").innerHTML = GRUMP;
  button.addEventListener("click", async () => {
    button.disabled = true;
    tile.classList.remove("caught");
    let text, caught = true;
    try { text = await TRICKS[tile.dataset.trick](); } catch (error) { text = reason(error); caught = false; }
    tile.querySelector(".outcome").textContent = text;
    void tile.offsetWidth; // so the pot pops up again
    tile.classList.toggle("caught", caught);
    button.disabled = false;
  });
}

begin().then(() => { busy = false; draw(); }).catch((error) => {
  $("boot-status").textContent = `Could not start the contract simulator. ${reason(error)}`;
  $("boot-status").hidden = false;
});
