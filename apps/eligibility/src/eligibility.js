import { duck, peg, wheel } from "./pegs.mjs";

// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./fair.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (time) => new Promise((resolve) => setTimeout(resolve, calm.matches ? 0 : time));

$("fair-wheel").innerHTML = wheel();
$("step-alice").insertAdjacentHTML("afterbegin", peg(0, 0));
$("step-bob").insertAdjacentHTML("afterbegin", peg(1, 1));
const DUCKS = ["#ffc233", "#e23763", "#2fb3a6", "#ff8f5a", "#8c6bd1"];
for (const [i, target] of document.querySelectorAll("[data-cheat]").entries()) target.querySelector(".duck").innerHTML = duck(DUCKS[i]);

function say(id, text, tone = "") {
  $(id).dataset.tone = tone;
  $(id).textContent = text;
}

// ---- The booth ----------------------------------------------------------------------

const NAMES = { alice: "Alice", bob: "Bob" };
let booth, busy = false;
const asked = () => Number(document.querySelector('[name="minimum"]:checked').value);

/** lit: undefined while nobody has answered, then what the visitor got. */
function sign(lit) {
  const limit = asked();
  $("try-sign").dataset.lit = lit === undefined ? "false" : lit ? "true" : "no";
  $("try-limit").textContent = `${limit}+`;
  $("try-word").textContent = lit === undefined ? "Waiting" : lit ? "Yes!" : "No";
  $("fair").dataset.gate = lit ? "open" : "shut";
  const { request, accepted } = booth.snapshot();
  $("seen").textContent = request.answered ? `Somebody is ${request.minimum} or over` : lit === false ? "Nothing. It stays dark" : "No answer yet";
  $("record").textContent = request.answered ? request.key : "Nothing";
  $("through").textContent = String(accepted);
}

/** The site makes a new question whenever the last one has its answer, or the limit changes. */
async function ask() {
  await booth.newRequest(asked());
  sign();
}

/** Slides a peg from where it stands to the middle of another element. */
function walk(node, target, { back = false, time = 750, fade } = {}) {
  if (calm.matches) return Promise.resolve();
  const from = node.getBoundingClientRect(), to = target.getBoundingClientRect();
  const away = `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.bottom - from.bottom}px)`;
  const hop = [{ transform: "none", opacity: 1 }, { transform: away, opacity: fade ? 0 : 1 }];
  return node.animate(back ? hop.toReversed() : hop, { duration: time, easing: "cubic-bezier(.5, 0, .3, 1)", fill: back ? "none" : "forwards" }).finished;
}

async function visit(name) {
  if (busy || !booth) return;
  busy = true;
  const person = $(`step-${name}`), others = document.querySelectorAll(".visitor, #try-limits");
  for (const other of others) other.disabled = true;
  try {
    if (booth.snapshot().request.answered) await ask(); else sign();
    say("booth-status", `${NAMES[name]} is behind the curtain…`);
    await walk(person.firstElementChild, $("door"), { fade: true });
    $("booth").classList.add("thinking");
    const limit = asked();
    let yes = true;
    try { await booth.present(name); } catch (error) {
      if (!/does not meet the threshold/.test(error.message)) throw error;
      yes = false;
    }
    await wait(900);
    $("booth").classList.remove("thinking");
    sign(yes);
    say("booth-status", yes ? `The sign says yes. It knows somebody is ${limit} or over. It doesn’t know it was ${NAMES[name]}, or that the card says ${name === "alice" ? 30 : 19}.`
      : `The contract turned ${NAMES[name]} down. Nothing was recorded, and the question is still open.`, yes ? "" : "error");
    const figure = person.firstElementChild;
    if (yes && !calm.matches) {
      figure.getAnimations().forEach((animation) => animation.cancel());
      await walk(figure, $("gate"), { time: 1100 });
      await wait(500);
    }
    figure.getAnimations().forEach((animation) => animation.cancel());
    if (!yes) await walk(figure, $("door"), { back: true, fade: true });
  } catch (error) {
    say("booth-status", `That didn’t work. ${error.message}`, "error");
  } finally {
    $("booth").classList.remove("thinking");
    for (const other of others) other.disabled = false;
    busy = false;
    person.focus({ preventScroll: true });
  }
}

// ---- The duck shoot: every cheat gets a booth of its own ------------------------------

const refused = async (attempt, reason) => {
  try { await attempt(); } catch (error) { if (reason.test(error.message)) return; throw error; }
  throw new Error("The contract let it through.");
};
const CHEATS = {
  async easier(fair) {
    await fair.issue("bob");
    await fair.present("bob", 10);
    if (fair.snapshot().request.answered) throw new Error("The contract let it through.");
    return "Bob proved he’s 10 or over, and that counts as another question. The sign asked for 21 and stays dark.";
  },
  async twice(fair) {
    await fair.issue("alice");
    await fair.present("alice");
    await refused(() => fair.present("alice"), /already been answered/);
    return "Refused. This question already has its yes, and the next visitor gets a new one.";
  },
  async pose(fair) {
    await fair.issue("alice");
    await fair.answerAsAliceFromIssuer();
    return "Refused. The office knows Alice’s age and wrote her card. The secret that answers is only on her phone.";
  },
  async returned(fair) {
    await fair.issue("alice");
    await fair.revoke("alice");
    await refused(() => fair.present("alice"), /No active credential path/);
    return "Refused. Once the office cancels a card, it can’t answer any more.";
  },
  async old(fair) {
    await fair.issue("alice");
    for (let season = 0; season <= fair.expiresAtEpoch; season += 1) await fair.advanceEpoch();
    await refused(() => fair.present("alice"), /has expired/);
    return "Refused. The card was good for three seasons, and this is the fourth.";
  },
};

async function cheat(target) {
  const button = target.querySelector("button"), outcome = target.querySelector(".outcome");
  button.disabled = true;
  target.classList.remove("hit");
  outcome.textContent = "Trying…";
  try {
    const fair = await openFair();
    await fair.newRequest(21);
    const text = await CHEATS[target.dataset.cheat](fair);
    await wait(350);
    target.classList.add("hit");
    outcome.textContent = text;
  } catch (error) {
    outcome.textContent = `That didn’t work. ${error.message}`;
  } finally { button.disabled = false; }
}

const openFair = () => import("./browser-simulator.js").then(({ openSimulator }) => openSimulator());

async function start() {
  booth = await openFair();
  await booth.issue("alice");
  await booth.issue("bob");
  await ask();
  for (const name of Object.keys(NAMES)) $(`step-${name}`).addEventListener("click", () => visit(name));
  for (const input of document.querySelectorAll('[name="minimum"]')) input.addEventListener("change", () => { say("booth-status", ""); ask(); });
  for (const target of document.querySelectorAll("[data-cheat]")) target.querySelector("button").addEventListener("click", () => cheat(target));
  for (const control of document.querySelectorAll(".visitor, #try-limits, [data-cheat] button")) control.disabled = false;
}

start().catch((error) => say("booth-status", "Could not start the practice contract. " + error.message, "error"));

import("./open-booth.mjs").then(({ start: openBooth }) => openBooth()).catch((error) => {
  console.warn(error);
  $("real-status").textContent = "This part could not start. Reload the page to try again.";
});
