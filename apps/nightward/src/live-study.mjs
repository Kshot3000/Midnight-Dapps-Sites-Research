// A real study on Midnight's Preview network. The asker sends invitations, every person swaps
// one for a seat that only their own browser knows, and answers under a code. Whoever holds the
// data looks the code up before they use it.
import { barcode } from "./barcode.mjs";
import { openBook } from "./book.mjs";
import { invitationLink, readLink, teamLink } from "./links.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { SAID_NO_CODES, explain } from "./reasons.mjs";
import { USES, answerOf, codesFor, dataCode, hasSeat, isUnused, lockAbout, newLinkKey, newSecret, readCode, readNames, readStudy, readUses, shortCode, spaced, startedWith, tidy } from "./study.mjs";

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook();
const STEPS = {
  proving: "Making the proof in your browser.",
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody else got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
const now = () => Math.floor(Date.now() / 1000);
const day = (seconds) => new Date(seconds * 1000).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
const page = () => `${location.origin}${location.pathname}`;
const say = (text, bad = false) => { $("study-status").textContent = text; if (bad) $("study-status").dataset.tone = "error"; else delete $("study-status").dataset.tone; };
const line = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const button = (words, run, className = "button") => { const item = Object.assign(line("button", words, className), { type: "button" }); item.addEventListener("click", run); return item; };

let api, prover, chain, working = false, looked = 0;
let here;              // the study on the page: { address, link, role, invitation, view }
let starting = false;  // filling in the form for another study
let drawn = "";        // the answer the tick boxes show, so a look at the network doesn't undo a tick
const known = new Set();

const proving = async () => (prover ??= (await import("./prover.mjs")).openProver());
const mine = () => book.studies()[here?.address] ?? {};
const controls = () => document.querySelectorAll("#real button, #real input, #real textarea");

async function look(study = here) {
  const record = await chain.readContract(NETWORK, study.address);
  // Throws unless this is a study with this page's rules, which nobody can change.
  if (!known.has(study.address)) {
    const [{ inspect, checkStart }, first] = await Promise.all([import("./send.mjs"), chain.readFirst(NETWORK, study.address)]);
    await inspect(record, await proving());
    await checkStart(first, { prover: await proving(), args: startedWith });
  }
  known.add(study.address);
  here = { ...study, view: await readStudy(record.ledger, study) };
  looked = now();
}

async function busy(text, work) {
  if (working) return;
  working = true;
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
const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); say(said); } catch { say(text); } };

// ---- What people do -----------------------------------------------------------------------

$("study-new").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("study-title").value, asked = $("study-uses").value, names = $("study-names").value, days = Number(document.querySelector('[name="study-days"]:checked').value);
  busy("Setting up the study…", async () => {
    const link = newLinkKey(), uses = readUses(asked), people = readNames(names).map((name) => ({ name, invitation: newSecret() }));
    const args = [await lockAbout({ title, uses }, link), BigInt(people.length), BigInt(now() + days * 86_400), codesFor(people.map(({ invitation }) => invitation))];
    const { deploy } = await import("./send.mjs");
    let address;
    await deploy({ api, network: NETWORK, prover: await proving(), args, onAddress: (at) => { address = at; book.note(at, { title: tidy(title), link, people }); }, onStep: (step) => say(STEPS[step]) })
      .catch((error) => { if (error.step !== "send") book.forget(address); throw error; });
    await chain.waitFor(NETWORK, address, () => true);
    await look({ address, link, role: "asker" });
    starting = false;
    event.target.reset();
    say("Your study is on the network. Send each person their own invitation.");
  });
});

const join = () => busy("Getting your code…", async () => {
  // A try that may still be on its way keeps its secret, so the seat isn't lost.
  const { address, link, invitation, view } = here, kept = mine().secret, secret = kept ?? newSecret();
  book.note(address, { title: view.title, link, invitation, secret });
  await send({ circuit: "join", privateState: { invitation, seatSecret: secret }, landed: ({ ledger }) => hasSeat({ record: ledger }, secret) }, () => { if (!kept) book.note(address, { secret: undefined }); });
  await look();
  say("It’s yours. Keep using this browser, because nobody can bring a lost code back.");
});

const answer = (yes) => busy(STEPS.proving, async () => {
  const { secret } = mine(), wanted = Array.from({ length: USES }, (_, i) => Boolean(yes[i]));
  await send({ circuit: "answer", args: [wanted], privateState: { seatSecret: secret }, landed: ({ ledger }) => String(answerOf({ record: ledger }, secret)) === String(wanted) });
  await look();
  drawn = "";
  say(wanted.some(Boolean) ? "Saved. Change it here whenever you like." : "Saved. Your code says no to everything now.");
});
$("seat-answer").addEventListener("submit", (event) => { event.preventDefault(); answer(Array.from($("seat-uses").querySelectorAll("input"), ({ checked }) => checked)); });
$("seat-back").addEventListener("click", () => answer([]));

$("desk-look").addEventListener("submit", (event) => {
  event.preventDefault();
  busy("Looking on the test network…", async () => {
    await look();
    const { view } = here, code = readCode($("desk-code").value), found = view.answers.find((each) => each.code === code);
    const agreed = view.uses.filter((_, i) => found?.yes[i]), box = $("desk-said");
    box.dataset.answer = !view.over && agreed.length ? "yes" : "no";
    box.replaceChildren(line("b", view.over ? "The study is over. Don’t use this data any more." : !found ? "Nobody answered under this code. Don’t use this data." : agreed.length ? "You may use it for:" : "They said no. Don’t use this data."));
    if (!view.over && agreed.length) { const list = line("ul"); list.append(...agreed.map((use) => line("li", use))); box.append(list); }
    say("");
  });
});
// An answer on the screen belongs to the code it was for.
$("desk-code").addEventListener("input", () => $("desk-said").replaceChildren());

// ---- What they see --------------------------------------------------------------------------

function renderDesk() {
  const { view, address, link } = here, { people } = mine(), { uses, answers, over } = view;
  $("desk-title").textContent = view.title;
  const so = `${answers.length} of ${view.size} ${answers.length === 1 ? "has" : "have"} answered.`;
  $("desk-count").textContent = over ? `The study ended on ${day(view.ends)}, and every yes ended with it.` : `${so} They can change their mind until ${day(view.ends)}, when every yes ends.`;
  $("desk-act").replaceChildren(...(people ? [button("Copy the link for your team", () => copy(teamLink(page(), address, link), "Copied. Whoever opens it can look up codes. It needs no wallet."))] : []));
  $("desk-board").hidden = !answers.length;
  if (answers.length) {
    const table = line("table"), head = line("tr"), rows = answers.map(({ code, yes }) => {
      const row = line("tr");
      row.append(Object.assign(line("th", spaced(code)), { scope: "row" }), ...uses.map((use, i) => { const cell = line("td"), ok = yes[i] && !over; cell.dataset.use = use; cell.append(line("span", ok ? "Yes" : "No", ok ? "yes" : "no")); return cell; }));
      return row;
    });
    head.append(Object.assign(line("th", "Code"), { scope: "col" }), ...uses.map((use, i) => {
      const cell = Object.assign(line("th", use), { scope: "col" }), codes = over ? [] : answers.filter(({ yes }) => yes[i]).map(({ code }) => code);
      if (codes.length) cell.append(button(codes.length === 1 ? "Copy the code that said yes" : `Copy the ${codes.length} codes that said yes`, () => copy(codes.join("\n"), `Copied ${codes.length === 1 ? "the code" : `the ${codes.length} codes`} for “${use}”, as they are now. Copy them again before you use the data again.`), "text-button"));
      return cell;
    }));
    table.append(head, ...rows);
    $("desk-board").replaceChildren(table);
  }
  $("desk-people-part").hidden = !people;
  $("desk-people").replaceChildren(...(people ?? []).map(({ name, invitation }) => {
    const item = line("li"), unused = isUnused(view, invitation);
    item.append(line("b", name), line("span", unused ? "Hasn’t used the invitation" : "Has a code"));
    if (unused && !over) { const send = button("Copy invitation", () => copy(invitationLink(page(), address, link, invitation), `Copied ${name}’s invitation. It works once, so send it only to ${name}.`)); send.setAttribute("aria-label", `Copy ${name}’s invitation`); item.append(send); }
    return item;
  }));
}

async function renderSeat() {
  const { view, invitation, address } = here, { secret } = mine(), seat = Boolean(secret) && hasSeat(view, secret), given = seat ? answerOf(view, secret) : undefined, used = !seat && !isUnused(view, invitation ?? 0n), some = given?.some(Boolean);
  $("seat-title").textContent = view.title;
  $("seat-next").textContent = view.over ? `This study ended on ${day(view.ends)}. Every yes ended with it.` : seat ? given ? some ? `Your answer is on the network. It counts until ${day(view.ends)}, or until you change it.` : "Your code says no to everything." : "Your code is ready. Send your data with the code on it, and leave your name off." : used ? "This invitation was used already. If that wasn’t you, tell whoever sent it to you." : "They want to know what they may do with your data. You get a code, and answer under that. They can see that you took part, but not which answer is yours.";
  $("seat-alone").textContent = seat && !given && !view.over && view.taken < 2 ? "Nobody else has a code yet. Answer now and they can tell it’s yours." : "";
  $("seat-act").replaceChildren(...(api && !seat && !used && !view.over ? [button("Get my code", join, "button primary")] : []));
  $("seat-answer").hidden = !seat || view.over;
  $("seat-back").hidden = !some;
  const shows = `${address} ${given}`;
  if (seat && shows !== drawn) {
    drawn = shows;
    $("seat-uses").replaceChildren($("seat-uses").firstElementChild, ...view.uses.map((use, i) => { const label = line("label"), box = Object.assign(line("input"), { type: "checkbox", checked: Boolean(given?.[i]) }); label.append(box, line("span", use)); return label; }));
  }
  // Without a wallet the boxes show the answer, and can't change it.
  $("seat-answer").inert = !api;
  $("seat-sticker").hidden = !seat;
  $("seat-until").textContent = view.over ? "Over" : `Until ${day(view.ends)}`;
  if (seat) { const code = await shortCode(address, dataCode(secret)); if (here?.address === address) { $("seat-code").textContent = spaced(code); $("seat-bars").innerHTML = barcode(code); } }
}

const roleOf = ({ people, secret }) => people ? "asker" : secret ? "person" : "team";

function render() {
  const studies = Object.entries(book.studies()), showing = here?.view && !starting, person = showing && here.role === "person";
  const others = showing && studies.length === 1 && studies[0][0] === here.address ? [] : studies;
  $("study-mine").hidden = !studies.length;
  $("study-mine").replaceChildren(...others.map(([address, { title, link, ...rest }]) => {
    const item = button(title, () => busy("Looking on the test network…", async () => { starting = false; $("desk-look").reset(); $("desk-said").replaceChildren(); await look({ address, link, role: roleOf(rest), invitation: rest.invitation }); say(""); }));
    item.setAttribute("aria-pressed", String(Boolean(showing) && here.address === address));
    return item;
  }), ...(api && showing ? [button("Ask something new", () => { starting = true; say(""); render(); }, "text-button")] : []));
  $("real").classList.toggle("visiting", Boolean(showing) && !mine().people);
  $("study-new").hidden = !api || Boolean(showing);
  $("study-desk").hidden = !showing || person;
  $("study-seat").hidden = !person;
  if (person) renderSeat(); else if (showing) renderDesk();
  // Looking up a code needs no wallet.
  $("study-connect").hidden = Boolean(api) || Boolean(showing && (!person || here.view.over));
  // What the page says belongs next to the button that was pressed.
  const spot = person ? $("seat-help") : showing ? $("desk-help") : $("study-help-home");
  if ($("study-help").parentElement !== spot) spot.append($("study-help"));
  if (working) for (const each of controls()) each.disabled = true;
}

function listWallets() {
  const found = findWallets();
  $("study-none").hidden = found.length > 0;
  $("study-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say("");
  }), "button primary")));
}

async function visit() {
  const link = readLink(location.hash), [[address, last] = []] = Object.entries(book.studies()).slice(-1);
  here = undefined;
  starting = false;
  drawn = "";
  say("");
  render();
  if (link) $("real").scrollIntoView({ behavior: "instant" });
  if (link?.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  if (!link && !last) return;
  say("Looking on the test network…");
  try {
    await look(link ? { address: link.address, link: link.link, role: link.team ? "team" : "person", invitation: link.invitation } : { address, link: last.link, role: roleOf(last), invitation: last.invitation });
    say("");
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no study at this link on the test network. A new one can take a minute to show up." : explain(error), true);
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
    if (document.hidden || working || !here?.view || starting || now() - looked < 8) return;
    looked = now();
    const before = here, shows = ({ taken, said, over }) => `${taken} ${said} ${over}`;
    chain.readContract(NETWORK, before.address).then(async ({ ledger }) => {
      const view = await readStudy(ledger, before);
      if (working || here !== before || shows(view) === shows(before.view)) return;
      here = { ...before, view };
      // A looked-up answer may not be true any more.
      $("desk-said").replaceChildren();
      render();
    }).catch(() => {});
  }, 1000);
}
