// The practice night: one pass, the real door and a copycat, on the compiled contract.
import { PASS, QUEUE, door, glyph } from "./club.mjs";
import { openSimulator } from "./simulator.js";

const REAL = "https://members.example", FAKE = "https://members-login.example";
const LAST_NIGHT = 2;
const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const pause = (time) => new Promise((resolve) => setTimeout(resolve, still.matches ? 0 : time));
const reason = (error) => String(error?.message ?? error);

$("pass").innerHTML = PASS;
$("queue").innerHTML = QUEUE;
$("door-real").innerHTML = door("members.example");
$("door-fake").innerHTML = door("members-login.example", true);
const doors = { [REAL]: $("door-real"), [FAKE]: $("door-fake") };

// The foil changes colour as it turns, like the real thing.
addEventListener("pointermove", ({ clientX, clientY }) => {
  if (still.matches) return;
  $("pass").style.setProperty("--x", (clientX / innerWidth - .5).toFixed(3));
  $("pass").style.setProperty("--y", (clientY / innerHeight - .5).toFixed(3));
}, { passive: true });

let night, commitment, holding = false, busy = true;

function say(text) { $("night-status").textContent = text; }

function draw() {
  const { active, accepted, epoch } = night.snapshot();
  $("active").textContent = active;
  $("accepted").textContent = accepted;
  $("epoch").textContent = epoch;
  $("pass").classList.toggle("held", Boolean(commitment));
  $("pass").classList.toggle("dead", Boolean(commitment) && (!holding || epoch > LAST_NIGHT));
  $("pass").querySelector(".until").textContent = !commitment ? "" : !holding ? "Cancelled" : epoch > LAST_NIGHT ? "Expired" : `Good until night ${LAST_NIGHT}`;
  $("get-pass").hidden = Boolean(commitment) && holding && epoch <= LAST_NIGHT;
  $("get-pass").textContent = commitment ? "Start a new night" : "Get a pass";
  $("get-pass").disabled = busy;
  $("next-night").disabled = $("cancel-pass").disabled = busy || !holding;
  $("next-night").hidden = $("cancel-pass").hidden = !commitment;
  for (const place of Object.values(doors)) place.querySelector("button").disabled = busy || !commitment;
}

function reset(place) {
  place.classList.remove("open", "shut");
  place.querySelector(".asks i").innerHTML = place.querySelector(".gets i").innerHTML = "";
}

async function act(work) {
  if (busy) return;
  busy = true;
  draw();
  try { await work(); } catch (error) { say(reason(error)); }
  busy = false;
  draw();
}

async function begin() {
  night = await openSimulator();
  commitment = undefined;
  holding = false;
  for (const place of Object.values(doors)) reset(place);
}

/** The pass goes to a door and comes back. */
function carry(place) {
  if (still.matches) return pause(0);
  const card = $("pass").getBoundingClientRect(), frame = place.querySelector(".frame-in").getBoundingClientRect();
  const x = frame.left + frame.width / 2 - card.left - card.width / 2, y = frame.top + frame.height * .62 - card.top - card.height / 2;
  const scale = frame.width * .42 / card.width;
  const there = `translate(${x}px, ${y}px) scale(${scale}) rotate(-4deg)`;
  const trip = $("pass").animate([{ transform: "none" }, { transform: there, offset: .4, easing: "linear" }, { transform: there, offset: .62 }, { transform: "none" }], { duration: 1500, easing: "cubic-bezier(.3, 0, .2, 1)" });
  return Promise.race([trip.finished, pause(800)]);
}

/** The copycat runs next door with the answer it got. */
async function relay(from, to) {
  if (still.matches) return;
  const code = from.querySelector(".gets i"), a = code.getBoundingClientRect(), b = to.querySelector(".lamp").getBoundingClientRect();
  const copy = code.cloneNode(true);
  copy.className = "stolen";
  Object.assign(copy.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px` });
  document.body.append(copy);
  await copy.animate([{ transform: "none" }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) rotate(-180deg)`, offset: .7 }, { transform: `translate(${b.left - a.left + 30}px, ${b.top - a.top + 190}px) rotate(-320deg)`, opacity: 0, easing: "ease-in" }], { duration: 1300, easing: "cubic-bezier(.4, 0, .3, 1)" }).finished;
  copy.remove();
}

async function show(site) {
  const place = doors[site], real = doors[REAL], copied = site === FAKE;
  for (const each of Object.values(doors)) reset(each);
  // The real door asks. A copycat can only pass that same question on.
  const question = await night.issueChallenge(REAL);
  for (const each of copied ? [real, place] : [place]) each.querySelector(".asks i").innerHTML = glyph(question);
  say(copied ? "The fake door copies the real door’s question and asks you." : "The door asks a new question. Your pass answers.");
  await carry(place);
  try { await night.present(question, site); } catch (error) {
    place.classList.add("shut");
    const text = reason(error);
    return say(/expired/.test(text) ? `The contract refused. This pass ran out after night ${LAST_NIGHT}.` : /unregistered or revoked/.test(text) ? "No answer. A cancelled pass is off the list, so it can’t prove anything." : text);
  }
  place.querySelector(".gets i").innerHTML = glyph(await night.answerFor(question, site));
  draw();
  if (!copied) {
    if (!night.checkChallenge()) throw new Error("The door did not get its answer.");
    place.classList.add("open");
    return say("Open. The door knows a working pass answered, and not whose.");
  }
  await relay(place, real);
  if (night.checkChallenge()) throw new Error("The copycat got in.");
  real.classList.add("shut");
  place.classList.add("shut");
  say("The fake door took your answer to the real one, and it didn’t fit. Every answer is made for one address.");
}

$("get-pass").addEventListener("click", () => act(async () => {
  if (commitment) await begin();
  commitment = night.createPass();
  await night.register(commitment, LAST_NIGHT);
  holding = true;
  say(`It works for two nights. Only a scrambled code of it is on the list.`);
}));
$("next-night").addEventListener("click", () => act(async () => {
  await night.advanceEpoch();
  for (const place of Object.values(doors)) reset(place);
  const { epoch } = night.snapshot();
  say(epoch > LAST_NIGHT ? "Your pass has run out. Try a door anyway." : epoch === LAST_NIGHT ? "This is your pass’s last night." : "The sun came up and went down again.");
}));
$("cancel-pass").addEventListener("click", () => act(async () => {
  await night.revoke(commitment);
  holding = false;
  for (const place of Object.values(doors)) reset(place);
  say("Cancelled. Try a door anyway.");
}));
for (const [site, place] of Object.entries(doors)) place.querySelector("button").addEventListener("click", () => act(() => show(site)));

// ---- Ways to sneak in, each on a fresh contract -----------------------------------------------

async function guest(until = LAST_NIGHT) {
  const club = await openSimulator();
  const code = club.createPass();
  await club.register(code, until);
  return { club, code };
}
const SNEAKS = {
  print: { refusal: /Issuer authorization required/, words: "Only whoever runs the list can add to it.", async run() {
    const club = await openSimulator();
    await club.forge(club.createPass(), 99);
  } },
  repeat: { refusal: /already been used/, words: "Every question is good for one answer.", async run() {
    const { club } = await guest();
    const question = await club.issueChallenge(REAL);
    await club.present(question, REAL);
    await club.present(question, REAL);
  } },
  date: { refusal: /Path does not match/, words: "The last night is part of the pass. Change it, and it’s a different pass.", async run() {
    const { club } = await guest();
    await club.present(await club.issueChallenge(REAL), REAL, { expiry: 99n, keptPath: club.path() });
  } },
  cancelled: { refusal: /not in the current active tree/, words: "The list changed when you were cancelled. Your old place on it means nothing.", async run() {
    const { club, code } = await guest();
    const keptPath = club.path();
    await club.revoke(code);
    await club.present(await club.issueChallenge(REAL), REAL, { keptPath });
  } },
  old: { refusal: /has expired/, words: "The contract keeps count of the nights.", async run() {
    const { club } = await guest();
    for (let i = 0; i <= LAST_NIGHT; i++) await club.advanceEpoch();
    await club.present(await club.issueChallenge(REAL), REAL);
  } },
};
for (const poster of document.querySelectorAll("[data-sneak]")) {
  const button = poster.querySelector("button"), { run, refusal, words } = SNEAKS[poster.dataset.sneak];
  button.addEventListener("click", async () => {
    button.disabled = true;
    poster.classList.remove("refused");
    let text = "The contract let it through.", refused = false;
    try { await run(); } catch (error) { refused = refusal.test(reason(error)); text = refused ? words : reason(error); }
    poster.querySelector(".outcome").textContent = text;
    void poster.offsetWidth; // so the sign lands again
    poster.classList.toggle("refused", refused);
    button.disabled = false;
  });
}

begin().then(() => { busy = false; say("You have no pass yet."); draw(); }).catch((error) => {
  $("boot-status").textContent = `Could not start the contract simulator. ${reason(error)}`;
  $("boot-status").hidden = false;
});
