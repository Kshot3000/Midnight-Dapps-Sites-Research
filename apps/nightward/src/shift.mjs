import { DOOR, FILMS, VISITORS, XRAY } from "./ward.mjs";
import { STUDY, TRAIN_AI, openSimulator } from "./browser-simulator.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, still.matches ? 0 : ms));
const WHAT = { [TRAIN_AI]: "training an AI", [STUDY]: "a medical study" };
const TAG = { [TRAIN_AI]: "AI TRAINING", [STUDY]: "MEDICAL STUDY" };

// One visitor a night, in this order.
const CALLERS = [
  { who: "lab", name: "A software lab", kind: "criteria", scope: TRAIN_AI, says: "We want to train an AI on scans like yours. Did you say yes to that?" },
  { who: "study", name: "A university", kind: "criteria", scope: STUDY, says: "We’re running a medical study. Did you say yes to that?" },
  { who: "company", name: "A company", kind: "licence", scope: TRAIN_AI, says: "We’ll pay 250 for a licence to train our AI. Do we have your yes?" },
  { who: "inspector", name: "An inspector", kind: "audit", scope: STUDY, says: "I check up on medical studies. Is there a yes for this one?" },
];

$("film").innerHTML = XRAY;
$("films").innerHTML = FILMS;
$("door").innerHTML = DOOR;
const ward = $("ward"), buttons = $("choices"), status = $("ward-status");
const visitor = ward.querySelector(".visitor"), sign = ward.querySelector(".sign");

let simulator, snap, caller, busy = false;

function light(state) { // "" is off
  ward.dataset.sign = state;
  sign.textContent = { yes: "YES", no: "NO", ask: "?" }[state] ?? "";
}

function show(text, choices, { title, quote = "" } = {}) {
  if (title) $("ward-title").textContent = title;
  $("quote").textContent = quote;
  status.textContent = text;
  buttons.replaceChildren(...choices.map(([label, act, main]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = main ? "button primary" : "button";
    button.textContent = label;
    button.addEventListener("click", () => press(act));
    return button;
  }));
}

function draw() {
  snap = simulator.snapshot();
  const { consent, night } = snap;
  ward.classList.toggle("tagged", Boolean(consent?.live));
  if (consent) {
    ward.querySelector(".tag-top").textContent = "YES TO";
    ward.querySelector(".tag-what").textContent = TAG[consent.scope];
  }
  $("night").textContent = `Night ${night}`;
}

async function press(act) {
  if (busy) return;
  busy = true;
  const hadFocus = buttons.contains(document.activeElement);
  for (const button of buttons.children) button.disabled = true;
  try {
    await act();
  } catch (error) {
    show(`Something went wrong: ${error.message}`, [["Start again", begin, true]]);
  } finally {
    busy = false;
    if (hadFocus) buttons.querySelector("button")?.focus({ preventScroll: true });
  }
}

// The public record, as frames on a strip of film.
function record(what, detail) {
  const frame = document.createElement("li");
  const title = document.createElement("strong"), text = document.createElement("span");
  title.textContent = what;
  text.textContent = detail;
  frame.append(title, text);
  $("record").prepend(frame);
}

async function begin() {
  simulator = await openSimulator();
  $("record").replaceChildren();
  light("");
  visitor.innerHTML = "";
  draw();
  chooseYes("Your scans are at the hospital, and researchers want them. Say yes to one thing. Everything else stays a no.");
}

function chooseYes(text) {
  show(text, [
    ["Yes to training an AI", () => signYes(TRAIN_AI), true],
    ["Yes to a medical study", () => signYes(STUDY), true],
  ], { title: "What’s OK with you?" });
}

async function signYes(scope) {
  await simulator.sign(scope);
  draw();
  ward.classList.remove("scanning");
  void ward.offsetWidth;
  ward.classList.add("scanning");
  record("A yes was signed", `${snap.consent.mark} until night ${snap.consent.lastNight}. Not who, or to what.`);
  await wait(900);
  show(`Your hospital wrote it down. It’s good until night ${snap.consent.lastNight}, and you can take it back any time.`,
    [["See who’s at the door", knock, true]], { title: `Yes to ${WHAT[scope]}` });
}

async function knock() {
  caller = CALLERS[(snap.night - 1) % CALLERS.length];
  await simulator.knock(caller.kind, caller.scope);
  visitor.innerHTML = VISITORS[caller.who];
  light("ask");
  if (!still.matches) {
    visitor.animate([{ transform: "translateY(90px)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,1.3,.4,1)" });
    $("door").animate([{ transform: "none" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], { duration: 110, iterations: 3, delay: 380 });
  }
  draw();
  await wait(600);
  show("Only you can answer. They can’t look it up behind your back.", [["Answer", reply, true], ["Say nothing", silence]],
    { title: `${caller.name} knocks`, quote: caller.says });
}

async function pulse() {
  if (still.matches) return;
  const from = ward.querySelector(".heart").getBoundingClientRect(), to = ward.querySelector(".lamp").getBoundingClientRect(), box = ward.getBoundingClientRect();
  const at = (r) => [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
  const [x0, y0] = at(from), [x1, y1] = at(to);
  const dots = Array.from({ length: 9 }, (_, i) => {
    const dot = document.createElement("i");
    dot.className = "pulse";
    ward.append(dot);
    const path = Array.from({ length: 13 }, (_, n) => {
      const t = n / 12;
      return { transform: `translate(${x0 + (x1 - x0) * t}px, ${y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 46}px) scale(${1 - i * .09})`, opacity: t === 0 ? 0 : 1 };
    });
    return dot.animate(path, { duration: 720, delay: i * 28, easing: "ease-in", fill: "both" }).finished.finally(() => dot.remove());
  });
  ward.querySelector(".heart").animate([{ transform: "none" }, { transform: "scale(1.16)" }, { transform: "none" }], { duration: 300, iterations: 2 });
  await Promise.all(dots);
}

function afterwards() {
  const choices = [["Next night", nextNight, true]];
  if (snap.consent.live) choices.push(["Take my yes back", takeBack]);
  return choices;
}

async function reply() {
  let refused = "";
  try { await simulator.answer(); } catch (error) { refused = error.message; }
  await pulse();
  draw();
  if (!refused && snap.request.answered) {
    light("yes");
    const bought = caller.kind === "licence";
    record({ criteria: "A question got a yes", licence: "A licence was given", audit: "An inspector got a yes" }[caller.kind],
      bought ? "For training an AI, at 250. Not whose yes." : `${snap.request.key} Not who asked, or whose yes.`);
    show(bought ? "They have a licence, and the deal is public: training an AI, for 250. No coins move here. Your scans didn’t go anywhere."
      : "They know a live yes covers this. They don’t know your name, and your scans didn’t go anywhere.", afterwards(), { title: "The sign says yes" });
    return;
  }
  light("no");
  let why;
  if (/does not cover the asked/.test(refused)) why = `You said yes to ${WHAT[snap.consent.scope]}, and to nothing else. The contract won’t stretch it.`;
  else if (/has expired/.test(refused)) why = `Your yes ran out after night ${snap.consent.lastNight}, so it can’t be used any more.`;
  else throw new Error(refused);
  show(why, afterwards(), { title: "The sign says no" });
}

async function silence() {
  light("no");
  await wait(300);
  show("You didn’t answer, and nobody can do it for you. They leave without a yes.", afterwards(), { title: "They got no yes" });
}

async function nextNight() {
  await simulator.nextNight();
  light("");
  visitor.innerHTML = "";
  draw();
  if (!still.matches) await ward.animate([{ filter: "brightness(1)" }, { filter: "brightness(.15)" }, { filter: "brightness(1)" }], { duration: 700 }).finished;
  const { consent } = snap;
  if (consent.live) return knock();
  chooseYes(`Your yes ran out after night ${consent.lastNight}. Sign a new one, or leave it at no.`);
}

async function takeBack() {
  await simulator.takeBack();
  draw();
  record("A yes was ended", `${snap.consent.mark} Ended by the patient.`);
  // Ask the contract once more, about the thing that was a yes,
  // so the sign shows its answer and not ours.
  await simulator.knock("criteria", snap.consent.scope);
  let refused = "";
  try { await simulator.answer(); } catch (error) { refused = error.message; }
  if (!/No live consent/.test(refused)) throw new Error(refused || "The contract still took a yes that was taken back.");
  light("no");
  await wait(300);
  show("Done, and you didn’t have to ask the hospital. From now on it’s a no. Anything a researcher already has, this can’t call back.",
    [["Sign a new yes", async () => { light(""); visitor.innerHTML = ""; chooseYes("It can be the same thing or the other one. The old yes stays ended."); }, true]], { title: "You took it back" });
}

// Each trick gets a ward of its own and the same contract.
async function wardWith({ kind = "criteria", scope = TRAIN_AI, ask = TRAIN_AI } = {}) {
  const fresh = await openSimulator();
  await fresh.sign(scope);
  await fresh.knock(kind, ask);
  return fresh;
}
async function refused(action, expected) {
  let message = "";
  try { await action(); } catch (error) { message = error.message; }
  if (!message) throw new Error("The contract let that through.");
  if (!expected.test(message)) throw new Error(message);
}

const TRICKS = {
  async hospital() {
    const fresh = await wardWith();
    await refused(() => fresh.hospitalAnswers(), /Path does not match the consent/);
    return "The secret that says yes never left the patient’s phone. The hospital only has a key made from it.";
  },
  async twice() {
    const fresh = await wardWith();
    await fresh.answer();
    await refused(() => fresh.answer(), /already been answered/);
    return "One question, one answer. To check again, they have to ask again.";
  },
  async swap() {
    const fresh = await wardWith({ ask: STUDY });
    await fresh.answerOwnScope();
    if (fresh.snapshot().request.answered) throw new Error("The swapped answer counted.");
    return "The contract filed it as an answer to some other question. The university’s own question still has no yes.";
  },
  async old() {
    const fresh = await wardWith();
    const place = fresh.place();
    await fresh.takeBack();
    await refused(() => fresh.answerFrom(place), /not in the current active tree/);
    return "The old copy no longer fits the list, so it’s worth nothing.";
  },
  async late() {
    const fresh = await wardWith();
    for (let i = 0; i < 4; i++) await fresh.nextNight();
    await fresh.knock("criteria", TRAIN_AI);
    await refused(() => fresh.answer(), /has expired/);
    return "It was good for four nights, and this is the fifth.";
  },
  async undo() {
    const fresh = await wardWith();
    await fresh.takeBack();
    await refused(() => fresh.hospitalGrantsAgain(), /already been granted/);
    return "Once the patient ends a yes, nobody can switch it back on. It takes a new one.";
  },
};
for (const tile of document.querySelectorAll("[data-trick]")) {
  const button = tile.querySelector("button"), lamp = tile.querySelector(".lamp-box");
  button.disabled = false;
  button.addEventListener("click", async () => {
    button.disabled = true;
    tile.classList.remove("caught");
    lamp.textContent = "";
    let text, caught = true;
    try { text = await TRICKS[tile.dataset.trick](); } catch (error) { text = error.message; caught = false; }
    tile.querySelector(".outcome").textContent = text;
    lamp.textContent = caught ? "NO" : "?";
    void tile.offsetWidth; // so the sign flickers again
    tile.classList.toggle("caught", caught);
    button.disabled = false;
  });
}

begin().catch((error) => {
  $("boot-status").textContent = `Could not start the contract simulator. ${error.message}`;
  $("boot-status").hidden = false;
});
