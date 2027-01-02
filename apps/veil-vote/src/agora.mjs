import { Vote, decodeOpening, encodeOpening, openSimulator, voterKey } from "./simulator.mjs";
import { CUP, LOOK, PLACES, VASE } from "./vase.mjs";

const CAST_UNTIL = 60, COUNT_UNTIL = 120;
const FRIENDS = Object.keys(PLACES);
const SAID = { [Vote.YES]: "Yes", [Vote.NO]: "No", [Vote.ABSTAIN]: "Neither" };
const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 50rem)");
const wait = (ms) => new Promise((done) => setTimeout(done, still.matches ? 0 : ms));
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const randomBytes = () => crypto.getRandomValues(new Uint8Array(32));

$("vase").innerHTML = VASE;
$("cup").innerHTML = CUP;
const vase = $("vase"), svg = vase.querySelector("svg"), pebbles = vase.querySelector(".pebbles"), choices = $("choices");
const friend = (name) => vase.querySelector(`[data-name="${name}"]`);

function arrange() {
  svg.setAttribute("viewBox", narrow.matches ? "228 10 544 590" : "0 10 1000 590");
  for (const name of FRIENDS) friend(name).setAttribute("transform", `translate(${PLACES[name][Number(narrow.matches)]} 470)`);
  for (const name of FRIENDS) friend(name).firstElementChild.setAttribute("transform", (PLACES[name][0] > 500 ? "scale(-1 1)" : "") + (narrow.matches ? "scale(.8)" : ""));
}
arrange();
narrow.addEventListener("change", arrange);

/** A new vote with its list closed and voting open. Each call carries only that person's secret. */
async function newVote(question) {
  const organizerSecret = randomBytes();
  const proposalId = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(question)));
  const sim = await openSimulator({ organizerSecret, proposalId, castDeadline: CAST_UNTIL, countDeadline: COUNT_UNTIL });
  const secrets = Object.fromEntries(["You", ...FRIENDS].map((name) => [name, randomBytes()]));
  for (const secret of Object.values(secrets)) await sim.enrol(organizerSecret, voterKey(secret));
  await sim.openVoting(organizerSecret);
  return { sim, secrets, organizerSecret };
}

let vote, stones, landed, busy = false;

const arc = (from, to, lift) => Array.from({ length: 13 }, (_, i) => {
  const t = i / 12;
  return { transform: `translate(${from[0] + (to[0] - from[0]) * t}px, ${from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * lift}px)` };
});
async function fly(stone, from, to, lift, duration) {
  if (!still.matches) await stone.animate(arc(from, to, lift), { duration, easing: "ease-in-out" }).finished;
  stone.style.transform = `translate(${to[0]}px, ${to[1]}px)`;
}

// A pebble goes in. Whatever it was, it's clay before it reaches the urn.
async function castFrom(name, choice) {
  await vote.sim.cast(vote.secrets[name], choice);
  const stone = document.createElementNS("http://www.w3.org/2000/svg", "g");
  pebbles.append(stone);
  stones[name] = stone;
  let from = [500, 30];
  if (name === "You") {
    stone.innerHTML = LOOK[choice];
    stone.style.transform = "translate(500px, 30px)";
    await wait(450);
  } else {
    const x = PLACES[name][Number(narrow.matches)], size = narrow.matches ? .8 : 1;
    from = [x + (x > 500 ? -58 : 58) * size, 470 - 177 * size];
  }
  stone.innerHTML = LOOK.clay;
  if (name !== "You") friend(name).classList.add("done");
  await fly(stone, from, [500, 92], name === "You" ? 0 : 90, name === "You" ? 420 : 620);
  await fly(stone, [500, 92], [500, 190], 0, 160);
  publicly();
}

// Opening a ballot is public, so this is when everybody learns what it says.
async function openFor(name, opening = vote.sim.findOpening(vote.secrets[name])) {
  await vote.sim.count(opening);
  vote.published.set(hex(opening.marker), opening.vote);
  const stone = stones[name], place = landed[opening.vote]++;
  hop(vase.querySelector(".urn"));
  await fly(stone, [500, 190], [500, 78], 0, 180);
  stone.innerHTML = LOOK[opening.vote];
  svg.querySelector(".tally").before(stone); // in front of the urn now
  await fly(stone, [500, 78], [{ 0: 272 + place * 35, 1: 728 - place * 35, 2: 500 + (place % 2 ? 1 : -1) * Math.ceil(place / 2) * 35 }[opening.vote], 542], 60, 620);
  publicly();
}

function hop(node) {
  node.classList.remove("hop");
  void node.getBoundingClientRect();
  node.classList.add("hop");
}

// Everything here is read from the contract's ledger.
function publicly() {
  const state = vote?.sim.ledger();
  vase.querySelector(".yes").textContent = state?.yes ?? 0n;
  vase.querySelector(".no").textContent = state?.no ?? 0n;
  vase.querySelector(".neither").textContent = state?.abstain ? `Neither ${state.abstain}` : "";
  $("ballots").replaceChildren(...(state ? [...state.ballots] : []).map(([marker]) => {
    const said = vote.published.get(hex(marker));
    const slip = document.createElement("li"), word = document.createElement("strong"), code = document.createElement("code");
    slip.className = said === undefined ? "sealed" : "opened";
    word.textContent = said === undefined ? "Sealed" : SAID[said];
    code.textContent = hex(marker).slice(0, 10) + "…";
    slip.append(word, code);
    return slip;
  }));
}

function tell(title, text, list = []) {
  $("stage").textContent = title;
  $("feedback").textContent = text;
  $("ask").hidden = Boolean(vote);
  choices.replaceChildren(...list.map(([label, act, kind]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `button ${typeof kind === "number" ? "stone" : kind ?? ""}`;
    if (typeof kind === "number") button.dataset.vote = kind;
    button.textContent = label;
    button.addEventListener("click", () => press(act));
    return button;
  }));
}
async function press(act) {
  if (busy) return;
  busy = true;
  const inside = document.activeElement?.closest(".desk");
  for (const button of document.querySelectorAll(".desk button")) button.disabled = true;
  try {
    await act();
  } catch (error) {
    tell("That didn’t work", error.message, [["Start again", begin, "main"]]);
  } finally {
    busy = false;
    for (const button of document.querySelectorAll(".desk button")) button.disabled = false;
    if (inside) (vote ? choices.querySelector("button") : $("question"))?.focus({ preventScroll: true });
  }
}

function begin() {
  vote = undefined;
  stones = {};
  landed = { [Vote.YES]: 0, [Vote.NO]: 0, [Vote.ABSTAIN]: 0 };
  for (const stone of vase.querySelectorAll("svg > g[style], .pebbles > g")) stone.remove();
  for (const name of FRIENDS) friend(name).classList.remove("done", "gone");
  publicly();
  tell("What do you want to know?", "Ask something they can answer with a yes or a no.");
}

$("ask").addEventListener("submit", (event) => {
  event.preventDefault();
  const question = $("question").value.trim();
  if (!question) return;
  press(async () => {
    vote = { ...await newVote(question), question, published: new Map() };
    publicly();
    tell(question, "Pick a pebble. It turns to clay on the way down, so nobody can tell which one you took.",
      [[SAID[Vote.YES], () => cast(Vote.YES), Vote.YES], [SAID[Vote.NO], () => cast(Vote.NO), Vote.NO], [SAID[Vote.ABSTAIN], () => cast(Vote.ABSTAIN), Vote.ABSTAIN]]);
  });
});

async function cast(choice) {
  tell(vote.question, "Yours is in. Now the others.");
  await castFrom("You", choice);
  for (const name of FRIENDS) {
    // Nobody is told how a friend votes, this page included, until their ballot is opened.
    const mind = Math.random();
    await castFrom(name, mind < .5 ? Vote.YES : mind < .92 ? Vote.NO : Vote.ABSTAIN);
  }
  ready("Five pebbles, and they all look the same. Nothing is counted while people can still vote.");
}
const ready = (text) => tell(vote.question, text, [["Close the vote", close, "main"], ["Peek inside", peek]]);

async function peek() {
  let refusal = "";
  try { await vote.sim.count(vote.sim.findOpening(vote.secrets.You)); } catch (error) { refusal = error.message; }
  if (!/Voting is still open/.test(refusal)) throw new Error(refusal || "The contract opened a ballot too early.");
  hop(vase.querySelector(".urn"));
  ready("The contract won’t open a ballot before voting closes. Not even your own.");
}

async function close() {
  vote.sim.advanceTo(CAST_UNTIL);
  friend("Dev").classList.add("gone");
  tell(vote.question, "Voting is closed. Everyone opens their own, in no special order.");
  await wait(700);
  const order = ["You", "Ada", "Ben", "Cleo"].map((name) => [Math.random(), name]).sort(([a], [b]) => a - b);
  for (const [, name] of order) await openFor(name);
  tell("Dev went home", "Dev’s ballot is still shut. Dev gave you an opening code, so you can open it for them. You can’t change what it says.",
    [["Open it for Dev", async () => {
      const code = encodeOpening(vote.sim.findOpening(vote.secrets.Dev)); // made on Dev's device, sent to you
      await openFor("Dev", decodeOpening(code));
      finish(true);
    }, "main"], ["Leave it shut", () => finish(false)]]);
}

function finish(helped) {
  vote.sim.advanceTo(COUNT_UNTIL);
  const { yes, no, abstain, ballots, counted } = vote.sim.ledger();
  const shut = Number(ballots.size() - counted.size());
  const same = [yes, no, abstain].filter(Boolean).length < 2;
  const secret = same ? "Everyone counted said the same, so this time it’s no secret." : helped ? "The code showed you what Dev said. Nobody can tell who the others are." : "Nobody can tell who said what.";
  for (const name of FRIENDS) hop(friend(name).firstElementChild);
  tell(yes > no ? "It’s a yes" : no > yes ? "It’s a no" : "It’s a tie",
    `“${vote.question}” ${yes} yes, ${no} no${abstain ? `, ${abstain} neither` : ""}.${shut ? " One ballot was never opened, so it isn’t counted." : ""} Anyone can check the count. ${secret}`,
    [["Ask something else", begin, "main"]]);
}

async function refused(action, expected) {
  let message = "";
  try { await action(); } catch (error) { message = error.message; }
  if (!message) throw new Error("The contract let that through.");
  if (!expected.test(message)) throw new Error(message);
}
const TRICKS = {
  async twice() {
    const { sim, secrets } = await newVote("twice");
    await sim.cast(secrets.Ada, Vote.YES);
    await refused(() => sim.cast(secrets.Ada, Vote.NO), /already voted/);
    return "Every voter gets one marker per vote. Ada’s is used, though nobody can tell it’s hers.";
  },
  async stranger() {
    const { sim } = await newVote("stranger");
    await refused(() => sim.cast(randomBytes(), Vote.YES), /Not an enrolled voter|Path is not for this voter/);
    return "Each place only fits the secret it was made for.";
  },
  async early() {
    const { sim, secrets } = await newVote("early");
    await sim.cast(secrets.Ben, Vote.NO);
    await refused(() => sim.count(sim.findOpening(secrets.Ben)), /Voting is still open/);
    return "No ballot opens until voting closes. Until then there is no count to look at.";
  },
  async swap() {
    const { sim, secrets } = await newVote("swap");
    await sim.cast(secrets.Dev, Vote.NO);
    sim.advanceTo(CAST_UNTIL);
    await refused(() => sim.count({ ...sim.findOpening(secrets.Dev), vote: Vote.YES }), /does not match the ballot/);
    return "The seal was made for a no, and only a no fits it.";
  },
  async late() {
    const { sim, secrets } = await newVote("late");
    sim.advanceTo(CAST_UNTIL);
    await refused(() => sim.cast(secrets.Cleo, Vote.YES), /Voting has closed/);
    return "Nothing goes in once the count can start.";
  },
  async stuff() {
    const { sim, organizerSecret } = await newVote("stuff");
    await refused(() => sim.enrol(organizerSecret, voterKey(randomBytes())), /Enrolment is closed/);
    return "The list froze when voting opened, for the organizer too.";
  },
};
for (const shard of document.querySelectorAll("[data-trick]")) {
  const button = shard.querySelector("button");
  button.disabled = false;
  button.addEventListener("click", async () => {
    button.disabled = true;
    shard.classList.remove("caught");
    let text, caught = true;
    try { text = await TRICKS[shard.dataset.trick](); } catch (error) { text = error.message; caught = false; }
    shard.querySelector(".outcome").textContent = text;
    void shard.offsetWidth; // so the word is scratched in again
    shard.classList.toggle("caught", caught);
    button.disabled = false;
  });
}

begin();
