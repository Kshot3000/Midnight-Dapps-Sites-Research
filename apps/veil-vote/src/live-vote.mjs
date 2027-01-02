// A real vote for a group, on Midnight's Preview network. Everybody votes from their
// own browser. No ballot is ever opened: only all of them together say anything.
import { openBook } from "./book.mjs";
import { lockName, lockQuestion, newLinkKey, newSecret, readVote, seatFor, seatKey, startedWith, tidy } from "./group.mjs";
import { readLink, voteLink } from "./links.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { SAID_NO_CODES, explain } from "./reasons.mjs";

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook();
const STEPS = {
  proving: "Making the proof in your browser. It takes a few seconds.",
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody else got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
const now = () => Math.floor(Date.now() / 1000);
const list = (names) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const people = (count) => count === 1 ? "one more person" : `${count} more people`;
const moment = (seconds) => new Date(seconds * 1000).toLocaleString("en-US", { weekday: "short", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const page = () => `${location.origin}${location.pathname}`;
const say = (text, bad = false) => { $("group-status").textContent = text; if (bad) $("group-status").dataset.tone = "error"; else delete $("group-status").dataset.tone; };
const line = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const button = (words, run, className = "button") => { const item = Object.assign(line("button", words, className), { type: "button" }); item.addEventListener("click", run); return item; };
const stone = (look) => { const item = line("i", "", "pebble"); item.dataset.look = look; return item; };

let api, prover, chain, working = false, looked = 0;
let here;              // the vote on the page: { address, link, view, me }
let starting = false;  // filling in the form for another vote
const known = new Set();

const proving = async () => (prover ??= (await import("./prover.mjs")).openProver());

async function look(address = here.address, link = here.link) {
  const record = await chain.readContract(NETWORK, address);
  // Throws unless this is a vote with this page's rules, which nobody can change.
  if (!known.has(address)) {
    const [{ inspect, checkStart }, first] = await Promise.all([import("./send.mjs"), chain.readFirst(NETWORK, address)]);
    await inspect(record, await proving());
    await checkStart(first, { prover: await proving(), args: startedWith });
  }
  known.add(address);
  const view = await readVote(record.ledger, link);
  here = { address, link, view, me: seatFor(view, book.votes()[address]?.secret) };
  looked = now();
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = () => document.querySelectorAll("#real button, #real input");
  for (const each of controls()) each.disabled = true;
  say(text);
  try { await work(); } catch (error) {
    console.warn(error);
    say(explain(error), true);
  } finally {
    working = false;
    for (const each of controls()) each.disabled = false;
    render();
  }
}
/** unsent hears about a failure after which the transaction can't be on its way. */
async function send(options, unsent = () => {}) {
  const { call } = await import("./send.mjs");
  let sent = false;
  try {
    await call({ api, network: NETWORK, address: here.address, prover: await proving(), ...options, onStep: (step) => { sent ||= step === "submitting"; say(STEPS[step]); } });
  } catch (error) { if (!sent || SAID_NO_CODES.includes(error.code)) unsent(); throw error; }
}
const copyLink = async () => {
  const link = voteLink(page(), here.address, here.link);
  try { await navigator.clipboard.writeText(link); say("Link copied. Send it only to the people who should vote: it opens the question and the names."); } catch { say(link); }
};

// ---- What people do -----------------------------------------------------------------------

$("group-open").addEventListener("submit", (event) => {
  event.preventDefault();
  const question = $("group-question").value, answers = [...document.querySelectorAll("[data-answer]")].map(({ value }) => value).filter((text) => tidy(text));
  const name = $("group-host").value, size = $("group-size").valueAsNumber, hours = Number(document.querySelector('[name="group-hours"]:checked').value);
  busy("Setting up the vote…", async () => {
    const link = newLinkKey(), secret = newSecret(), args = [await lockQuestion(question, answers, link), BigInt(answers.length), BigInt(size), BigInt(now() + hours * 3600), seatKey(secret), await lockName(name, link)];
    const { deploy } = await import("./send.mjs");
    let where;
    await deploy({ api, network: NETWORK, prover: await proving(), args, onAddress: (at) => { where = at; book.note(at, { question: tidy(question), link, secret }); }, onStep: (step) => say(STEPS[step]) })
      .catch((error) => { if (error.step !== "send") book.forget(where); throw error; });
    await chain.waitFor(NETWORK, where, () => true);
    await look(where, link);
    starting = false;
    event.target.reset();
    say("Your vote is open, and you have the first seat. Now send the link to the others.");
  });
});

$("group-join").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("group-who").value, { address, link, view } = here;
  busy("Taking your seat…", async () => {
    // A try that may still be on its way keeps its secret, so the seat isn't lost.
    const kept = book.votes()[address], secret = kept?.secret ?? newSecret(), locked = await lockName(name, link), mine = seatKey(secret);
    book.note(address, { question: view.question, link, secret });
    await send({ circuit: "join", args: [locked], privateState: { seatSecret: secret }, landed: ({ ledger }) => [...ledger.seats].some(([, { key }]) => key.x === mine.x && key.y === mine.y) }, () => { if (!kept) book.forget(address); });
    await look();
    say(here.view.ready ? "You have the last seat, so the voting has started." : "You have a seat. When everyone is here, you can vote.");
  });
});

$("group-ballot").addEventListener("submit", (event) => {
  event.preventDefault();
  const picked = document.querySelector('[name="group-choice"]:checked'), choice = BigInt(picked.value), number = BigInt(here.me.number);
  busy(STEPS.proving, async () => {
    await send({ circuit: "vote", args: [number], privateState: { seatSecret: book.votes()[here.address].secret, choice }, landed: ({ ledger }) => ledger.ballots.member(number) });
    picked.checked = false;
    await look();
    say(here.view.stage === "done" ? "Yours was the last vote, so here is the result." : "Your vote is in. It isn’t written down anywhere, not even in this browser.");
  });
});

const release = () => busy(STEPS.proving, async () => {
  const number = BigInt(here.me.number);
  await send({ circuit: "release", args: [number], privateState: { seatSecret: book.votes()[here.address].secret }, landed: ({ ledger }) => ledger.released.member(number) });
  await look();
  say(here.view.stage === "done" ? "That was the last one, so here is the result." : "Done. The result shows when the others have done this too.");
});

// ---- What they see --------------------------------------------------------------------------

/** What whoever is here has to do next. */
function nextStep({ view, me }) {
  const left = view.size - view.seats.length, missing = list(view.missing.map(({ name }) => name));
  const invite = button("Copy the vote’s link", copyLink, left ? "button main" : "button");
  switch (view.stage) {
    case "joining": return me ? { text: `Waiting for ${people(left)}. Then the voting starts.`, act: [invite] } : { text: `${list(view.seats.map(({ name }) => name))} ${view.seats.length === 1 ? "is" : "are"} waiting for ${people(left)}.` };
    case "voting": {
      const waiting = view.missing.length === 1 ? `Only ${missing} still has to vote.` : `Still to vote: ${missing}.`;
      return me && !me.voted ? { text: `Pick one. Voting ends ${moment(view.deadline)}, or as soon as everyone has voted.` } : { text: `${waiting} Voting ends ${moment(view.deadline)}.`, act: me ? [invite] : [] };
    }
    case "releasing": {
      const left = view.voters.filter(({ released }) => !released), text = `${missing} didn’t vote in time. The result can still come out, once everyone who voted agrees to count without ${view.missing.length === 1 ? "that seat" : "those seats"}.`;
      return me?.voted && !me.released ? { text, act: [button("Count without them", release, "button main")] } : { text: `${text} Waiting for ${list(left.map(({ name }) => name))}.`, act: me ? [invite] : [] };
    }
    case "done": {
      const most = Math.max(...view.counts), top = view.answers.filter((_, i) => view.counts[i] === most);
      const alone = view.counts.filter(Boolean).length === 1 ? "Everyone said the same, so this time it’s no secret." : "Nobody can tell who said what.";
      return { text: `${top.length > 1 ? `It’s a tie between ${list(top)}.` : `${top[0]} wins.`} ${alone}`, act: [button("Copy the link to the result", copyLink)] };
    }
    default: return { text: !view.ready ? "This vote ended before every seat was taken." : view.voters.length ? `${view.voters.length === 1 ? "Only one person" : "Only two people"} voted in time. A total that small would give their votes away, so it stays sealed.` : "Nobody voted in time." };
  }
}

function renderVote() {
  const { view, me } = here, { text, act = [] } = nextStep(here), done = view.stage === "done";
  $("group-name").textContent = view.question;
  $("group-next").textContent = text;
  $("group-act").replaceChildren(...(api || done ? act : act.filter((each) => each.textContent.startsWith("Copy"))));
  $("group-join").hidden = Boolean(me) || view.stage !== "joining" || !api;

  const voting = Boolean(api) && view.stage === "voting" && me && !me.voted, options = $("group-options");
  $("group-ballot").hidden = !voting;
  if (voting && options.dataset.of !== here.address) {
    options.dataset.of = here.address;
    options.replaceChildren(...view.answers.map((answer, i) => {
      const label = line("label"), input = Object.assign(document.createElement("input"), { type: "radio", name: "group-choice", value: i, required: true });
      label.append(input, stone(i), line("span", answer));
      return label;
    }));
  }

  $("group-result").hidden = !done;
  $("group-result").replaceChildren(...(done ? view.answers.map((answer, i) => {
    const item = line("li"), row = line("div", "", "row");
    row.append(...Array.from({ length: view.counts[i] }, () => stone(i)));
    item.append(line("b", String(view.counts[i])), line("span", answer), row);
    return item;
  }) : []));

  $("group-seats").replaceChildren(...Array.from({ length: view.size }, (_, number) => {
    const person = view.seats[number], item = line("li");
    item.append(stone(!person ? "free" : person.voted ? "clay" : "ring"), line("b", person ? `${person.name}${number === me?.number ? " (you)" : ""}` : "Free seat"));
    if (person && view.stage !== "joining") item.append(line("small", person.voted ? "Has voted" : view.stage === "voting" ? "Not yet" : "Didn’t vote"));
    return item;
  }));
  const same = view.seats.filter(({ name }, i) => view.seats.some((other, j) => j !== i && other.name.toLowerCase() === name.toLowerCase()));
  $("group-twice").textContent = same.length ? `Two seats say ${same[0].name}. Ask if that’s right before you vote.` : "";
}

function render() {
  const votes = Object.entries(book.votes()), table = here && !starting, over = table && ["done", "over"].includes(here.view.stage);
  const again = () => button("Ask something else", () => { starting = true; say(""); render(); }, "plain");
  // One vote that is already on the page needs no button.
  const others = table && votes.length === 1 && votes[0][0] === here.address ? [] : votes;
  $("group-mine").hidden = !votes.length;
  $("group-mine").replaceChildren(...others.map(([address, { question, link }]) => {
    const item = button(question, () => busy("Looking on the test network…", async () => { starting = false; await look(address, link); say(""); }));
    item.setAttribute("aria-pressed", String(Boolean(table) && here.address === address));
    return item;
  }), ...(api && table && !over ? [again()] : []));
  $("group-open").hidden = !api || Boolean(table);
  $("group-table").hidden = !table;
  if (table) renderVote();
  if (api && over) $("group-act").append(again());
  const useless = table && here.view.ready && !here.me;
  $("group-connect").hidden = Boolean(api || over || useless);
  // What the page says belongs next to the button that was pressed.
  const spot = table ? $("group-todo") : $("group-help-home");
  if ($("group-help").parentElement !== spot) spot.append($("group-help"));
  if (working) for (const each of document.querySelectorAll("#real button, #real input")) each.disabled = true;
}

function listWallets() {
  const found = findWallets();
  $("group-none").hidden = found.length > 0;
  $("group-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say("");
  }), "button main")));
}

async function visit() {
  const link = readLink(location.hash), [[address, last] = []] = Object.entries(book.votes()).slice(-1);
  here = undefined;
  starting = false;
  say("");
  render();
  if (link) $("real").scrollIntoView({ behavior: "instant" });
  if (link?.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  if (!link && !last) return;
  say("Looking on the test network…");
  try {
    await look(link?.address ?? address, link?.link ?? last.link);
    say("");
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no vote at this link on the test network. A new one can take a minute to show up." : explain(error), true);
  }
  render();
}

export async function start() {
  chain = await import("./chain.mjs");
  listWallets();
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  addEventListener("hashchange", () => { if (!working) visit(); });
  await visit();
  setInterval(() => {
    if (document.hidden || working || !here || starting || now() - looked < 8) return;
    looked = now();
    const before = here, shows = ({ stage, seats }) => JSON.stringify([stage, seats.map(({ voted, released }) => [voted, released])]);
    chain.readContract(NETWORK, before.address).then(async ({ ledger }) => {
      const view = await readVote(ledger, before.link);
      if (working || here !== before || shows(view) === shows(before.view)) return;
      here = { ...before, view, me: seatFor(view, book.votes()[before.address]?.secret) };
      if (view.stage !== before.view.stage) say("");
      render();
    }).catch(() => {});
  }, 1000);
}
