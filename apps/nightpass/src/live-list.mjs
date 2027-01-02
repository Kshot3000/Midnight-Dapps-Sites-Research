// A real guest list on Midnight's Preview network. The host sends invitations, every guest
// swaps one for a pass that only their own browser knows, and the door learns no names.
import { openBook } from "./book.mjs";
import { PASS, door as doorMarkup } from "./club.mjs";
import { doorLink, invitationLink, readLink } from "./links.mjs";
import { codesFor, hasPass, isInside, isUnused, lockTitle, newDoorCode, newLinkKey, newSecret, questionFor, readList, readNames, startedWith, tidy } from "./list.mjs";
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
const say = (text, bad = false) => { $("list-status").textContent = text; if (bad) $("list-status").dataset.tone = "error"; else delete $("list-status").dataset.tone; };
const line = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const button = (words, run, className = "button") => { const item = Object.assign(line("button", words, className), { type: "button" }); item.addEventListener("click", run); return item; };

let api, prover, chain, working = false, looked = 0;
let here;              // the list on the page: { address, link, role, invitation, view }
let starting = false;  // filling in the form for another list
let welcome = 0;       // when the door last opened for somebody
const known = new Set();

const proving = async () => (prover ??= (await import("./prover.mjs")).openProver());
const mine = () => book.lists()[here?.address] ?? {};

async function look(list = here) {
  const record = await chain.readContract(NETWORK, list.address);
  // Throws unless this is a list with this page's rules, which nobody can change.
  if (!known.has(list.address)) {
    const [{ inspect, checkStart }, first] = await Promise.all([import("./send.mjs"), chain.readFirst(NETWORK, list.address)]);
    await inspect(record, await proving());
    await checkStart(first, { prover: await proving(), args: startedWith });
  }
  known.add(list.address);
  const view = await readList(record.ledger, list.link);
  here = { ...list, view };
  looked = now();
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = () => document.querySelectorAll("#real button, #real input, #real textarea");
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

$("list-new").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("list-title").value, names = $("list-names").value, hours = Number(document.querySelector('[name="list-hours"]:checked').value);
  busy("Setting up the list…", async () => {
    const link = newLinkKey(), guests = readNames(names).map((name) => ({ name, invitation: newSecret() }));
    const args = [await lockTitle(title, link), BigInt(guests.length), BigInt(now() + hours * 3600), codesFor(guests.map(({ invitation }) => invitation))];
    const { deploy } = await import("./send.mjs");
    let address;
    await deploy({ api, network: NETWORK, prover: await proving(), args, onAddress: (at) => { address = at; book.note(at, { title: tidy(title), link, guests }); }, onStep: (step) => say(STEPS[step]) })
      .catch((error) => { if (error.step !== "send") book.forget(address); throw error; });
    await chain.waitFor(NETWORK, address, () => true);
    await look({ address, link, role: "host" });
    starting = false;
    event.target.reset();
    say("Your list is on the network. Send each guest their own invitation.");
  });
});

const take = () => busy("Getting your pass…", async () => {
  // A try that may still be on its way keeps its secret, so the pass isn't lost.
  const { address, link, invitation, view } = here, kept = mine().secret, secret = kept ?? newSecret();
  book.note(address, { title: view.title, link, invitation, secret });
  await send({ circuit: "take", privateState: { invitation, passSecret: secret }, landed: ({ ledger }) => hasPass({ record: ledger }, secret) }, () => { if (!kept) book.note(address, { secret: undefined }); });
  await look();
  say("It’s yours. Keep using this browser, because nobody can bring a lost pass back.");
});

$("list-enter").addEventListener("submit", (event) => {
  event.preventDefault();
  const typed = $("list-code").value;
  busy(STEPS.proving, async () => {
    const question = await questionFor(here.address, typed), { secret } = mine();
    await send({ circuit: "enter", args: [question], privateState: { passSecret: secret }, landed: ({ ledger }) => isInside({ record: ledger }, secret) });
    event.target.reset();
    await look();
    say("");
  });
});

const openDoor = () => { here = { ...here, role: "door" }; say(""); render(); };
const nextGuest = () => { book.note(here.address, { code: newDoorCode() }); welcome = 0; renderDoor(); };

// ---- What they see --------------------------------------------------------------------------

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;

function renderHost() {
  const { view, address, link } = here, { guests } = mine();
  $("host-title").textContent = view.title;
  $("host-count").textContent = view.closed ? `The list is closed. ${count(view.inside, "guest", "guests")} came in.` : `${view.taken} of ${view.size} have their pass and ${view.inside} came in. Which ones came in, nobody can tell. The list closes ${moment(view.closes)}.`;
  $("host-guests").replaceChildren(...guests.map(({ name, invitation }) => {
    const item = line("li"), unused = isUnused(view, invitation);
    item.append(line("b", name), line("span", unused ? "No pass yet" : "Has a pass"));
    if (unused && !view.closed) { const send = button("Copy invitation", () => copy(invitationLink(page(), address, link, invitation), `Copied ${name}’s invitation. It works once, so send it only to ${name}.`)); send.setAttribute("aria-label", `Copy ${name}’s invitation`); item.append(send); }
    return item;
  }));
  $("host-act").replaceChildren(...(view.closed ? [] : [button("Open the door", openDoor, "button primary"), button("Copy the door’s link", () => copy(doorLink(page(), address, link), "Copied. Whoever minds the door opens this link. It needs no wallet."))]));
}

function renderGuest() {
  const { view, invitation } = here, { secret } = mine(), pass = Boolean(secret) && hasPass(view, secret), inside = pass && isInside(view, secret), used = !pass && !isUnused(view, invitation ?? 0n);
  $("guest-pass").classList.toggle("held", pass);
  $("guest-pass").classList.toggle("dead", inside || view.closed);
  $("guest-pass").querySelector(".until").textContent = !pass ? "" : inside ? "Used" : view.closed ? "Closed" : "Good for one visit";
  $("guest-title").textContent = view.title;
  $("guest-next").textContent = inside ? "You’re in. The door knows that somebody with a pass came in. It doesn’t know it was you." : view.closed ? "This list is closed." : pass ? `Your pass is ready. ${view.taken} of ${view.size} guests have theirs, and at the door they all look the same.` : used ? "This invitation was used already. If that wasn’t you, tell whoever sent it to you." : "You’re invited. Take your pass, and only this browser will know which one is yours.";
  const alone = pass && !inside && !view.closed && view.taken - view.inside < 2;
  $("guest-alone").textContent = alone ? "Yours is the only pass that isn’t inside yet. Go in now and the host can tell it’s you." : "";
  $("guest-act").replaceChildren(...(api && !pass && !used && !view.closed ? [button("Take my pass", take, "button primary")] : []));
  $("list-enter").hidden = !api || !pass || inside || view.closed;
}

async function renderDoor() {
  const { view, address } = here, place = $("list-gate");
  if (!mine().code) book.note(address, { title: view.title, link: here.link, code: newDoorCode() });
  const { code } = mine(), question = await questionFor(address, code);
  if (here?.role !== "door" || here.address !== address) return;
  const came = view.record.answered.member(question);
  if (came && !welcome) welcome = now();
  if (!place.firstElementChild) { place.innerHTML = doorMarkup(""); place.querySelector(".codes").remove(); place.querySelector(".button").remove(); }
  place.querySelector(".sign").textContent = view.title;
  place.classList.toggle("open", came);
  $("gate-code").textContent = `${code.slice(0, 3)} ${code.slice(3)}`;
  $("gate-ask").hidden = came || view.closed;
  $("gate-said").textContent = view.closed ? "The list is closed." : came ? "Come in! That’s a pass from the list, and its first time here." : "";
  $("gate-count").textContent = `${view.inside} of ${view.size} are in`;
  $("gate-next").replaceChildren(...(came && !view.closed ? [button("Next guest", nextGuest)] : []), ...(mine().guests ? [button("Back to the list", () => { here = { ...here, role: "host" }; say(""); render(); })] : []));
}

const roleOf = ({ guests, secret }) => guests ? "host" : secret ? "guest" : "door";

function render() {
  const lists = Object.entries(book.lists()), showing = here?.view && !starting;
  const others = showing && lists.length === 1 && lists[0][0] === here.address ? [] : lists;
  $("list-mine").hidden = !lists.length;
  $("list-mine").replaceChildren(...others.map(([address, { title, link, ...rest }]) => {
    const item = button(title, () => busy("Looking on the test network…", async () => { starting = false; welcome = 0; await look({ address, link, role: roleOf(rest), invitation: rest.invitation }); say(""); }));
    item.setAttribute("aria-pressed", String(Boolean(showing) && here.address === address));
    return item;
  }), ...(api && showing ? [button("Make a new list", () => { starting = true; say(""); render(); }, "text-button")] : []));
  $("real").classList.toggle("visiting", Boolean(showing) && here.role !== "host" && !mine().guests);
  $("list-new").hidden = !api || Boolean(showing);
  for (const [id, role, draw] of [["list-host", "host", renderHost], ["list-guest", "guest", renderGuest], ["list-door", "door", renderDoor]]) {
    $(id).hidden = !showing || here.role !== role;
    if (!$(id).hidden) draw();
  }
  // The door and the host's list need no wallet.
  $("list-connect").hidden = Boolean(api) || Boolean(showing && (here.role !== "guest" || here.view.closed));
  // What the page says belongs next to the button that was pressed.
  const spot = showing && here.role === "guest" ? $("guest-help") : showing && here.role === "host" ? $("host-help") : $("list-help-home");
  if ($("list-help").parentElement !== spot) spot.append($("list-help"));
  if (working) for (const each of document.querySelectorAll("#real button, #real input, #real textarea")) each.disabled = true;
}

function listWallets() {
  const found = findWallets();
  $("list-none").hidden = found.length > 0;
  $("list-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say("");
  }), "button primary")));
}

async function visit() {
  const link = readLink(location.hash), [[address, last] = []] = Object.entries(book.lists()).slice(-1);
  here = undefined;
  starting = false;
  welcome = 0;
  say("");
  render();
  if (link) $("real").scrollIntoView({ behavior: "instant" });
  if (link?.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  if (!link && !last) return;
  say("Looking on the test network…");
  try {
    await look(link ? { address: link.address, link: link.link, role: link.door ? "door" : "guest", invitation: link.invitation } : { address, link: last.link, role: roleOf(last), invitation: last.invitation });
    say("");
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no list at this link on the test network. A new one can take a minute to show up." : explain(error), true);
  }
  render();
}

export async function start() {
  $("guest-pass").innerHTML = PASS;
  chain = await import("./chain.mjs");
  listWallets();
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  addEventListener("hashchange", () => { if (!working) visit(); });
  await visit();
  setInterval(() => {
    if (document.hidden || working || !here?.view || starting) return;
    // Gives the guest time to read it, and the next one a code of their own.
    if (here.role === "door" && welcome && now() - welcome >= 12 && !here.view.closed) nextGuest();
    if (now() - looked < (here.role === "door" ? 3 : 8)) return;
    looked = now();
    const before = here, shows = ({ taken, inside, closed }) => `${taken} ${inside} ${closed}`;
    chain.readContract(NETWORK, before.address).then(async ({ ledger }) => {
      const view = await readList(ledger, before.link);
      if (working || here !== before || shows(view) === shows(before.view)) return;
      here = { ...before, view };
      render();
    }).catch(() => {});
  }, 1000);
}
