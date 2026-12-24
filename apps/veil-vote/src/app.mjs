import { Phase, Vote, openSimulator, voterKey } from "./simulator.mjs";

const castDeadline = 60;
const countDeadline = 120;
const voteNames = { [Vote.YES]: "Yes", [Vote.NO]: "No", [Vote.ABSTAIN]: "Abstain" };
const phases = ["setup", "enrolled", "voting", "counting", "ended"];

const get = (id) => document.getElementById(id);
const roleButtons = [...document.querySelectorAll("[data-role]")];
const who = get("who");
const feedback = get("feedback");
let election = null;
let role = "organizer";
let busy = false;

const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const short = (bytes) => hex(bytes).slice(0, 12) + "…";
const plural = (count, word) => count + " " + word + (count === 1 ? "" : "s");
const randomBytes = () => crypto.getRandomValues(new Uint8Array(32));

async function questionId(question) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(question)));
}

function phaseOf(state) {
  if (!state) return "setup";
  if (state.phase === Phase.ENROLMENT) return "enrolled";
  if (election.time < castDeadline) return "voting";
  if (election.time < countDeadline) return "counting";
  return "ended";
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderOrganizer(phase, state) {
  get("setup-form").hidden = phase !== "setup";
  get("manage").hidden = phase === "setup";
  if (phase === "setup") return;
  const [text, action] = {
    enrolled: [
      plural(Number(state.enrolled), "voter") + " on the list. Opening the vote freezes the list for good.",
      "Open voting",
    ],
    voting: ["Switch to Voter to cast ballots. You can’t read them, and neither can anyone else.", "Close voting"],
    counting: ["Voters now open their own ballots. You can’t open one for them without their secret.", "End counting"],
    ended: ["Counting is over. Any ballot still sealed was not counted.", "Start again"],
  }[phase];
  get("manage-text").textContent = text;
  get("advance").textContent = action;
}

function renderVoter(phase, state) {
  get("voter-wait").hidden = phase !== "setup";
  get("voter-desk").hidden = phase === "setup";
  if (phase === "setup") return;
  const voter = election.voters[who.value];
  const marker = election.sim.openingFor(voter.secret, Vote.YES).marker;
  const hasVoted = state.ballots.member(marker);
  const isCounted = state.counted.member(marker);
  get("cast-form").hidden = phase !== "voting";
  get("cast").textContent = hasVoted ? "Try to vote again" : "Seal and cast my vote";
  get("open-ballot").hidden = phase !== "counting" || !hasVoted || isCounted;
  get("receipt").hidden = !hasVoted;
  get("voter-text").textContent =
    phase === "enrolled" ? "Voting has not opened yet."
      : isCounted ? "Your ballot is open and counted."
        : phase === "voting" && hasVoted ? "Your sealed ballot is in. Come back after voting closes to open it."
          : phase === "voting" && !voter.enrolled ? "You are not on the voter list. Try to vote anyway and see what the contract does."
            : phase === "voting" ? "Only a sealed version of your vote leaves your device."
              : !hasVoted ? "You did not cast a ballot."
                : phase === "counting" ? "Open your ballot so it counts. This makes the vote public, but not your name."
                  : "Your ballot was never opened, so it was not counted.";
  if (hasVoted) {
    get("receipt-vote").textContent = "You voted " + voteNames[voter.vote];
    get("receipt-marker").textContent = short(marker);
  }
}

function renderPublic(phase, state) {
  get("public-question").textContent = election?.question ?? "Nothing yet. The ledger starts when the organizer creates the vote.";
  const [cast, counted] = [state?.ballots.size() ?? 0n, state?.counted.size() ?? 0n].map(Number);
  for (const option of ["yes", "no", "abstain"]) get(option).textContent = state?.[option] ?? 0n;
  get("turnout").textContent = state
    ? cast + " of " + plural(Number(state.enrolled), "voter") + " cast a ballot. " + counted + " opened."
    : "";

  // The contract keeps the counts. "More yes than no" is this page's rule.
  const result = get("result");
  result.hidden = phase !== "ended";
  if (phase === "ended") {
    result.textContent = (state.yes > state.no ? "Passed" : "Did not pass") +
      ", " + state.yes + " yes to " + state.no + " no." +
      (counted < cast ? " " + plural(cast - counted, "ballot") + " never opened." : "");
  }

  get("ballots").replaceChildren(...(state ? [...state.ballots] : []).map(([marker, commitment]) => {
    const key = hex(marker);
    const vote = election.published.get(key);
    const slip = element("li", "", vote === undefined ? "sealed" : "opened");
    slip.append(
      element("strong", vote === undefined ? "Sealed" : voteNames[vote]),
      element("code", "marker " + short(marker)),
      element("code", "seal " + short(commitment)),
    );
    return slip;
  }));
  get("roster").replaceChildren(...(election?.voters ?? []).filter(({ enrolled }) => enrolled).map(({ name, key }) => {
    const row = element("li", name + " ");
    row.append(element("code", short(key)));
    return row;
  }));
}

function render() {
  const focused = document.activeElement;
  const state = election?.sim.ledger();
  const phase = phaseOf(state);
  for (const step of document.querySelectorAll("[data-phase]")) {
    if (step.dataset.phase === phase) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
    step.toggleAttribute("data-done", phases.indexOf(step.dataset.phase) < phases.indexOf(phase));
  }
  renderOrganizer(phase, state);
  renderVoter(phase, state);
  renderPublic(phase, state);
  if (focused?.closest("[hidden]")) get(role + "-title").focus();
}

async function run(action, message) {
  if (busy) return;
  busy = true;
  get("workspace").setAttribute("aria-busy", "true");
  feedback.textContent = "";
  delete feedback.dataset.error;
  try {
    await action();
    feedback.textContent = message;
  } catch (error) {
    const refusal = /failed assert: (.*)/.exec(error.message);
    feedback.dataset.error = "";
    feedback.textContent = refusal ? "The contract refused: " + refusal[1] + "." : error.message;
  } finally {
    busy = false;
    get("workspace").removeAttribute("aria-busy");
    render();
  }
}

for (const button of roleButtons) {
  button.addEventListener("click", () => {
    if (busy) return;
    role = button.dataset.role;
    for (const control of roleButtons) {
      const active = control === button;
      control.setAttribute("aria-pressed", String(active));
      get(control.dataset.role).hidden = !active;
    }
    feedback.textContent = "";
    get(role + "-title").focus();
  });
}

get("setup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (election) return;
  run(async () => {
    const question = get("question").value.trim();
    const names = get("names").value.split("\n").map((name) => name.trim()).filter(Boolean);
    if (!question) throw new Error("Write a question first.");
    if (names.length < 2 || names.length > 12) throw new Error("List between 2 and 12 voters.");
    if (new Set(names).size !== names.length) throw new Error("Give each voter a different name.");

    const organizerSecret = randomBytes();
    const sim = await openSimulator({
      organizerSecret, proposalId: await questionId(question), castDeadline, countDeadline,
    });
    const voters = names.map((name) => {
      const secret = randomBytes();
      return { name, secret, key: voterKey(secret), enrolled: true };
    });
    for (const { key } of voters) await sim.enrol(organizerSecret, key);
    voters.push({ name: "Someone not on the list", secret: randomBytes(), enrolled: false });
    election = { sim, question, organizerSecret, voters, time: 0, published: new Map() };
    who.replaceChildren(...voters.map(({ name }, index) => new Option(name, index)));
  }, "Vote created. Check the public voter list, then open voting.");
});

get("advance").addEventListener("click", () => {
  const phase = phaseOf(election?.sim.ledger());
  const moveTo = (time) => {
    election.sim.advanceTo(time);
    election.time = time;
  };
  const step = {
    enrolled: [() => election.sim.openVoting(election.organizerSecret), "Voting is open. Switch to Voter to cast ballots."],
    voting: [() => moveTo(castDeadline), "Voting is closed. Switch to Voter to open each ballot."],
    counting: [() => moveTo(countDeadline), "Counting has ended."],
    ended: [() => { election = null; }, "Ready for a new vote."],
  }[phase];
  if (step) run(...step);
});

who.addEventListener("change", () => {
  feedback.textContent = "";
  get("cast-form").reset();
  render();
});

get("cast-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const voter = election?.voters[who.value];
  if (!voter) return;
  const vote = Number(new FormData(event.target).get("vote"));
  run(async () => {
    await election.sim.cast(voter.secret, vote);
    voter.vote = vote;
    event.target.reset();
  }, "Ballot cast. The public side shows a sealed slip, not your vote.");
});

get("open-ballot").addEventListener("click", () => {
  const voter = election?.voters[who.value];
  if (!voter) return;
  run(async () => {
    const opening = election.sim.openingFor(voter.secret, voter.vote);
    await election.sim.count(opening);
    // The vote is a public argument of the count call, so observers see it.
    election.published.set(hex(opening.marker), opening.vote);
  }, "Ballot opened and counted.");
});

render();
get("workspace").hidden = false;
