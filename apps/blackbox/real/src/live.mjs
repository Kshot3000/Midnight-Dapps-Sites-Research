// The page for a real box on Midnight's Preview network. Everybody in a group puts in one
// envelope, with a report in it or not, and the reader can open the reports only if enough
// people reported.
import { openBook } from "./book.mjs";
import { codesFor, hasPut, hasSeat, invitationCode, isUnused, lockTitle, newLinkKey, newSecret, readBox, readNames, startedWith, tidy } from "./box.mjs";
import * as chain from "./chain.mjs";
import { LONGEST, fill, newLock, newPair, open, readerCode, sizeOf } from "./envelope.mjs";
import { askLink, boxLink, invitationLink, readLink, readerLink } from "./links.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { SAID_NO_CODES, explain } from "./reasons.mjs";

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
const moment = (seconds) => new Date(seconds * 1000).toLocaleString("en-US", { weekday: "short", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const page = () => `${location.origin}${location.pathname}`;
const say = (text, bad = false) => { $("status").textContent = text; if (bad) $("status").dataset.tone = "error"; else delete $("status").dataset.tone; };
const line = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const button = (words, run, className = "button") => { const item = Object.assign(line("button", words, className), { type: "button" }); item.addEventListener("click", run); return item; };
const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); say(said); } catch { say(text); } };
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

let api, prover, working = false, looked = 0;
let here;           // the box on the page: { address, link, view }, with { invitation, part } from a link
let plan;           // what else the page shows: "start" or "reader"
let reader;         // who will read the box somebody is starting: { reader, name }
let opened;         // what the reader found: { reports, unreadable } or { shut: true }, for `envelopes` envelopes
const known = new Set();

const proving = async () => (prover ??= (await import("./prover.mjs")).openProver());
const mine = () => book.boxes()[here?.address] ?? {};

async function look(box = here) {
  const record = await chain.readContract(NETWORK, box.address);
  // Throws unless this is a box with this page's rules, which nobody can change.
  if (!known.has(box.address)) {
    const [{ inspect, checkStart }, first] = await Promise.all([import("./send.mjs"), chain.readFirst(NETWORK, box.address)]);
    await inspect(record, await proving());
    await checkStart(first, { prover: await proving(), args: startedWith });
  }
  known.add(box.address);
  here = { ...box, view: await readBox(box.address, record.ledger, box.link) };
  looked = now();
  tidyUp();
}

// Once somebody has their seat, the browser that invited them has no business keeping their part of the key.
function tidyUp() {
  const { people, secret } = mine();
  if (secret !== undefined && hasPut(here.view, secret)) forgetEnvelope();
  if (people?.some(({ invitation, code }) => invitation !== undefined && !isUnused(here.view, code))) book.note(here.address, { people: people.map((one) => isUnused(here.view, one.code) ? one : { name: one.name, code: one.code }) });
}

// With the secret gone, not even this browser can say which envelope it was.
const forgetEnvelope = () => { book.note(here.address, { done: true, secret: undefined, part: undefined }); here = { ...here, part: undefined }; };

const controls = () => document.querySelectorAll("main button, main input, main textarea");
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

// ---- What people do -----------------------------------------------------------------------

$("become").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = tidy($("reader-name").value);
  busy("Making your key…", async () => {
    if (!name) throw new Error("Type your name first, so that people know who reads it.");
    book.keepReader({ name, ...await newPair() });
    say("");
  });
});

$("start").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("box-title").value, names = $("box-names").value, needed = Number(document.querySelector('[name="needed"]:checked').value), days = Number(document.querySelector('[name="days"]:checked').value);
  busy("Setting up the box…", async () => {
    const link = newLinkKey(), group = readNames(names, needed), { lock, check, parts } = await newLock(group.length, needed);
    const people = group.map((name, i) => { const invitation = newSecret(); return { name, invitation, part: parts[i], code: invitationCode(invitation) }; });
    const args = [await lockTitle(title, reader.name, link), BigInt(people.length), BigInt(needed), BigInt(now() + days * 86400), reader.reader, lock, check, codesFor(people.map(({ invitation }) => invitation))];
    const { deploy } = await import("./send.mjs");
    let address;
    await deploy({ api, network: NETWORK, prover: await proving(), args, onAddress: (at) => { address = at; book.note(at, { title: tidy(title), link, people }); }, onStep: (step) => say(STEPS[step]) })
      .catch((error) => { if (error.step !== "send") book.forget(address); throw error; });
    await chain.waitFor(NETWORK, address, () => true);
    await look({ address, link });
    plan = reader = undefined;
    history.replaceState(null, "", page());
    event.target.reset();
    say("Your box is on the network. Send everybody their own invitation.");
  });
});

const join = () => busy("Taking your seat…", async () => {
  // A try that may still be on its way keeps its secret, so the seat isn't lost.
  const { address, link, invitation, part, view } = here, kept = mine().secret, secret = kept ?? newSecret();
  book.note(address, { title: view.title, link, invitation, part, secret });
  await send({ circuit: "join", privateState: { invitation, seatSecret: secret }, landed: ({ ledger }) => hasSeat({ record: ledger }, secret) }, () => { if (!kept) book.note(address, { secret: undefined }); });
  await look();
  say("This seat is yours. Keep using this browser.");
});

const put = (report) => busy("Sealing your envelope…", async () => {
  const { secret, part } = mine(), envelope = await fill({ address: here.address, reader: here.view.reader, lock: here.view.lock }, { report, part: part ?? here.part });
  await send({ circuit: "put", args: [envelope], privateState: { seatSecret: secret }, landed: ({ ledger }) => hasPut({ record: ledger }, secret) });
  forgetEnvelope();
  $("report").value = "";
  await look();
  say("");
});
$("write").addEventListener("submit", (event) => { event.preventDefault(); put($("report").value); });
$("empty").addEventListener("click", () => put(undefined));
$("report").addEventListener("input", () => {
  const left = LONGEST - sizeOf($("report").value);
  $("report-left").textContent = left < 0 ? `That’s ${-left} too many.` : left < 120 ? `${left} left` : "";
});

const tryOpen = () => busy("Trying every set of envelopes…", async () => {
  await look();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const found = await open(here.view, book.reader());
  opened = { address: here.address, envelopes: here.view.envelopes.length, ...(found ?? { shut: true }) };
  say("");
});

// ---- What they see --------------------------------------------------------------------------

const roleOf = ({ view, address }) => {
  const { people, secret, done } = book.boxes()[address] ?? {}, key = book.reader();
  if (here.invitation !== undefined || secret !== undefined || done) return here.asStarter && people ? "starter" : "member";
  if (people) return "starter";
  return key && same(key.public, view.reader) ? "reader" : "watcher";
};

function renderStage(role) {
  const { view } = here, { needed, people, envelopes } = view, found = opened?.address === here.address && opened.reports;
  $("box-name").textContent = view.title;
  $("box-count").textContent = `${envelopes.length} of ${people} envelopes are in.`;
  $("box-rule").textContent = found ? "" : `It opens if ${needed} or more have a report in them. ${view.closed ? "The box is closed, so no more envelopes go in." : `Envelopes go in until ${moment(view.closes)}.`}`;
  $("stage").classList.toggle("open", Boolean(found));
  $("slots").replaceChildren(...Array.from({ length: people }, (_, i) => line("i", "", i < envelopes.length ? "in" : "")));
  $("slots").setAttribute("aria-hidden", "true");
  $("papers").replaceChildren(...(found ? opened.reports.slice(0, 5).map(() => line("i")) : []));
  readerCode(view.reader).then((code) => { $("box-reader").textContent = role === "reader" ? `You’re the reader. Your code is ${code}.` : `${view.reads} reads it. To be sure, ask ${view.reads} for their code. It has to be ${code}.`; });
}

function renderStarter() {
  const { view, address, link } = here, { people } = mine();
  $("people").replaceChildren(...people.map(({ name, invitation, part, code }) => {
    const item = line("li"), unused = isUnused(view, code);
    item.append(line("b", name), line("span", unused ? "No seat yet" : "Has a seat"));
    if (unused && !view.closed) { const send = button("Copy invitation", () => copy(invitationLink(page(), address, link, invitation, part), `Copied ${name}’s invitation. It works once, so send it only to ${name}.`)); send.setAttribute("aria-label", `Copy ${name}’s invitation`); item.append(send); }
    return item;
  }));
  $("starter-act").replaceChildren(button(`Copy the link for ${view.reads}`, () => copy(boxLink(page(), address, link), `Copied. ${view.reads} opens it in the browser where they made their key.`)));
}

function renderMember() {
  const { view } = here, { secret, done, invitation = here.invitation } = mine(), seat = Boolean(secret) && hasSeat(view, secret), put = done || (seat && hasPut(view, secret)), used = !seat && !done && !isUnused(view, invitationCode(invitation ?? 0n));
  $("member-title").textContent = put ? "Your envelope is in" : seat ? "Fill your envelope" : used ? "This invitation was used already" : view.closed ? "This box is closed" : "You have a place in this group";
  $("member-next").textContent = put ? "It looks like all the others. Nobody can tell which one is yours or what’s in it, and this browser has forgotten it too." : used ? "If that wasn’t you, tell whoever sent it to you." : view.closed ? "No more envelopes go in." : seat ? "Put one in even if nothing happened. Empty envelopes hide the people who did write something." : "Take your seat first. After that, nothing you put in can be traced back to you.";
  const early = seat && !put && !view.closed && view.seated < view.people && view.seated - view.envelopes.length < 3;
  $("member-wait").textContent = early ? `Only ${view.seated} of ${view.people} people have a seat. If you wait until more do, your envelope has more to hide among.` : "";
  $("member-act").replaceChildren(...(api && !seat && !put && !used && !view.closed ? [button("Take my seat", join, "button primary")] : []));
  $("write").hidden = !api || !seat || put || view.closed;
}

function renderReader() {
  const { view } = here, found = opened?.address === here.address ? opened : undefined;
  $("reader-title").textContent = found?.reports ? `${found.reports.length} people reported` : found ? "It stays shut" : "You hold the reader’s key";
  $("reader-next").textContent = found?.reports ? `That’s enough to open all of their reports.${found.unreadable ? ` ${found.unreadable} of them can’t be read.` : ""}` : found ? `Fewer than ${view.needed} people reported, or nobody did. Your key can’t tell which, and neither can anything else.${view.closed ? "" : " Try again when more envelopes are in."}` : `Your key opens the envelopes only when at least ${view.needed} of them have a report. Nothing tells you how close it is.`;
  $("reader-act").replaceChildren(...(found?.reports && found.envelopes === view.envelopes.length ? [] : [button("Try to open it", tryOpen, "button primary")]));
  $("reports").replaceChildren(...(found?.reports ?? []).map((text) => line("li", text)));
}

function render() {
  const boxes = Object.entries(book.boxes()), key = book.reader(), role = !plan && here?.view ? roleOf(here) : undefined, home = !plan && !here?.view;
  document.body.classList.toggle("visiting", !home);
  $("home").hidden = !home;
  $("at-box").hidden = !role;
  $("mine").hidden = !home || !boxes.length;
  $("mine-list").replaceChildren(...boxes.map(([address, { title, link }]) => button(title, () => busy("Looking on the test network…", async () => { await look({ address, link }); say(""); }))));
  if (role) renderStage(role);
  for (const [id, draw] of [["starter", renderStarter], ["member", renderMember], ["reader", renderReader]]) { $(id).hidden = role !== id; if (role === id) draw(); }
  $("watcher").hidden = role !== "watcher";

  $("be-reader").hidden = plan !== "reader";
  $("become").hidden = Boolean(key);
  $("is-reader").hidden = !key;
  if (key) {
    readerCode(key.public).then((code) => { $("my-code").textContent = code; });
    $("reader-share").replaceChildren(button("Copy my reader link", () => copy(readerLink(page(), key.name, key.public), "Copied. Send it to whoever starts the box."), "button primary"));
  }

  $("starting").hidden = plan !== "start";
  $("need-reader").hidden = Boolean(reader);
  $("start").hidden = !reader || !api;
  $("start-reader").hidden = !reader;
  if (reader) readerCode(reader.reader).then((code) => { $("start-reader").textContent = `${reader.name} will read the reports. Before you start, ask ${reader.name} for their code. It has to be ${code}.`; });

  // Looking at a box and reading the reports need no wallet.
  const member = role === "member" && !mine().done && !here.view.closed;
  $("connect").hidden = Boolean(api) || !((plan === "start" && reader) || member);
  const spot = role === "member" ? $("help-member") : role === "starter" ? $("help-starter") : role === "reader" ? $("help-reader") : plan === "reader" ? $("help-become") : plan === "start" ? $("help-start") : $("help-home");
  if ($("help").parentElement !== spot) spot.append($("help"));
  $("back").hidden = home;
  const both = role && mine().people && (mine().secret !== undefined || mine().done || here.invitation !== undefined);
  $("switch").replaceChildren(...(both ? [button(role === "starter" ? "My own envelope" : "Everybody’s invitations", () => { here = { ...here, asStarter: role !== "starter" }; say(""); render(); })] : []));
  if (working) for (const each of controls()) each.disabled = true;
}

function listWallets() {
  const found = findWallets();
  $("none").hidden = found.length > 0;
  $("wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say("");
  }), "button primary")));
}

const go = (next) => { plan = next; here = undefined; say(""); render(); scrollTo(0, 0); };
$("go-start").addEventListener("click", () => go("start"));
$("ask-reader").addEventListener("click", () => copy(askLink(page()), "Copied. Send it to the person who should read the reports."));
$("go-read").addEventListener("click", () => go("reader"));
$("back").addEventListener("click", () => { reader = undefined; history.replaceState(null, "", page()); go(undefined); });

async function visit() {
  const link = readLink(location.hash);
  here = plan = reader = opened = undefined;
  say("");
  if (link?.reader) { reader = link; plan = "start"; }
  if (link?.ask) plan = "reader";
  render();
  if (link?.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  if (!link || link.reader || link.ask) return;
  say("Looking on the test network…");
  try { await look(link); say(""); } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no box at this link on the test network. A new one can take a minute to show up." : explain(error), true);
  }
  render();
}

listWallets();
// Wallets can add themselves a moment after the page loads.
setTimeout(() => { if (!api) listWallets(); }, 1000);
addEventListener("hashchange", () => { if (!working) visit(); });
visit();
setInterval(() => {
  if (document.hidden || working || !here?.view || now() - looked < 8) return;
  looked = now();
  const before = here, shows = ({ seated, envelopes, closed }) => `${seated} ${envelopes.length} ${closed}`;
  chain.readContract(NETWORK, before.address).then(async ({ ledger }) => {
    const view = await readBox(before.address, ledger, before.link);
    if (working || here !== before || shows(view) === shows(before.view)) return;
    here = { ...before, view };
    tidyUp();
    render();
  }).catch(() => {});
}, 1000);
