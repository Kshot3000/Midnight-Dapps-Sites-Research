import run from "../live/last-run-preview.json";
import { MACHINE, coinStack, postage, stacks } from "./adder.mjs";
import { readContract } from "./chain.mjs";
import { CLAIMS, readGroup, readGroups, seatNumber } from "./contract.mjs";
import { fromHex, toHex } from "./hex.mjs";
import { keepGroup, lockCopy, mergeGroups, openCopy, savedGroups, unpack } from "./keep.mjs";
import { NETWORK, connectWallet, findWallets } from "./midnight-wallet.mjs";
import { seatName, sharedNames } from "./names.mjs";
import { canClaim, CURRENCIES, money, MOST_PAY, standing, yearly } from "./pay.mjs";
import { openPractice } from "./practice.mjs";
import { Expected, explain } from "./reasons.mjs";
import { inviteHash, readInvite, recall, Room } from "./room.mjs";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const pause = (time) => new Promise((resolve) => setTimeout(resolve, still.matches ? 0 : time));
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
function el(tag, { text, className, on, ...attributes } = {}, ...children) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  if (on) node.addEventListener(tag === "form" ? "submit" : "click", on);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
function say(id, text = "", bad = false) {
  $(id).textContent = text;
  $(id).classList.toggle("bad", bad);
}
const show = (id) => { $(id).focus({ preventScroll: true }); $(id).scrollIntoView({ block: "start" }); };

// The adding machine in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./machine.mjs").then(({ openMachine }) => openMachine($("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

// ---- The wallet, for real groups ------------------------------------------------------

let connected, prover;
// Where to write while the wallet works: the line under the button that was pressed.
let reply = "outcome";
const PROVING = "Making the proof on this device. It takes a few seconds, and then your wallet will ask you.";
const PROGRESS = {
  proving: PROVING,
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing your last transaction. Keep this page open, and approve this one when it asks.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Someone else in the group got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
const backend = {
  ledger: () => readContract(run.address),
  async call(circuit, privateState, args, landed) {
    const api = await connected, { call } = await import("./send.mjs");
    prover ??= (await import("./prover.mjs")).openProver();
    await call({ api, network: NETWORK, address: run.address, circuit, privateState, args, landed, prover, onStep: (step) => say(reply, PROGRESS[step]) });
  },
};
/** Connects a wallet once. Asks which when there are several, with buttons in `place`. */
async function connect(place) {
  if (connected) return connected;
  const found = findWallets();
  if (!found.length) throw new Expected("No Midnight wallet found in this browser. Add 1AM or Lace, set it to the Preview testnet and reload this page.");
  const wallet = found.length === 1 ? found[0] : await new Promise((resolve) => {
    $(place).replaceChildren(...found.map((item) => el("button", { type: "button", className: "button", text: `Use ${item.name}`, on: () => { $(place).replaceChildren(); resolve(item); } })));
    $(place).firstChild.focus();
  });
  const attempt = connectWallet(wallet);
  connected = attempt;
  attempt.catch(() => { connected = undefined; });
  return attempt;
}

// ---- The group on the page ---------------------------------------------------------------

let room;
let busy = false;
let shown; // Which step is on the page, so typing is not lost when the group is read again.

function phase({ practice, group, number, full }) {
  if (group.stage === "seating") return number < 0 ? "join" : practice ? "check" : "gather";
  if (number < 0) return "outside";
  if (!group.seats[number].added) return "check";
  return full ? "answer" : "wait";
}

$("machine").innerHTML = MACHINE;

function envelopes({ group, number }) {
  const names = group.seats.map(({ sealedPay }) => seatName(sealedPay));
  const list = $("envelopes");
  const seats = names.map((name, index) => {
    const old = list.querySelector(`[data-seat="${index}"]`);
    const node = old ?? el("li", { "data-seat": index }, el("div", { className: "envelope" }, el("span", { className: "name" })));
    if (!old) node.firstChild.insertAdjacentHTML("beforeend", postage(group.seats[index].sealedPay));
    node.firstChild.classList.toggle("you", index === number);
    node.querySelector(".name").textContent = name;
    node.querySelector(".name").toggleAttribute("aria-current", index === number);
    if (group.seats[index].added && !node.querySelector(".stamp")) {
      if (old) feed(node.firstChild);
      node.firstChild.append(el("span", { className: "stamp", text: "Added" }));
    }
    return node;
  });
  if (group.stage === "seating" && number < 0) seats.push(el("li", {}, el("div", { className: "empty", text: "Yours" })));
  list.replaceChildren(...seats);
  $("seats-title").textContent = group.stage === "seating" ? `${plural(names.length, "envelope")} sealed` : `${group.added} of ${names.length} added`;
}

/** A copy of the envelope flies from the desk into the machine. */
function feed(envelope) {
  if (still.matches || !envelope.isConnected) return;
  const from = envelope.getBoundingClientRect(), machine = $("machine").getBoundingClientRect();
  const copy = envelope.cloneNode(true);
  copy.classList.add("flying");
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px` });
  document.body.append(copy);
  const scale = machine.width * .42 / from.width;
  const x = machine.left + machine.width / 2 - from.left - from.width / 2, y = machine.top + machine.height * .19 - from.top - from.height / 2;
  copy.animate([
    { transform: "none" },
    { transform: `translate(${x}px, ${y - from.height * scale}px) scale(${scale}) rotate(-5deg)`, clipPath: "inset(-20% -20% -20%)", offset: .68, easing: "ease-in" },
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: "inset(-20% -20% 50%)", offset: .84 },
    { transform: `translate(${x}px, ${y + from.height * scale * .5}px) scale(${scale})`, clipPath: "inset(-20% -20% 100%)" },
  ], { duration: 780, easing: "cubic-bezier(.3, .1, .3, 1)" }).finished.finally(() => copy.remove());
}

/** The digits are the contract's own locked total, which looks like noise until everyone is in. */
let digits = "", rolling;
function adder({ group, number, full, total }) {
  const sum = group.stage === "done" ? group.total : total;
  const open = full && sum !== undefined;
  const people = group.seats.length;
  const next = open ? cash(sum / people) : group.added ? String(group.lockedSum.x).slice(-9).replace(/(...)(?=.)/g, "$1 ") : "--- --- ---";
  $("adder").classList.toggle("open", open);
  $("m-label").textContent = open ? "Average" : group.added ? "Locked total" : "Empty";
  if (next !== digits) {
    clearInterval(rolling);
    let turns = still.matches || !digits ? 0 : 9;
    const roll = () => { $("m-digits").textContent = turns-- > 0 ? next.replace(/\d/g, () => Math.floor(Math.random() * 10)) : next; if (turns < 0) clearInterval(rolling); };
    roll();
    if (turns >= 0) rolling = setInterval(roll, 45);
  }
  digits = next;
  const lines = group.seats.filter(({ added }) => added).map((seat) => el("p", { className: seat.number === number ? "line mine" : "line", text: String(seat.number + 1).padStart(2, "0") }, el("i")));
  const key = `${lines.length}${open}`;
  if ($("tape").dataset.key === key) return;
  $("tape").dataset.key = key;
  $("tape").replaceChildren(el("p", { className: "heading", text: "PAY, ADDED UP" }), ...lines, ...(open ? [el("p", { className: "sum", text: "Average" }, el("b", { text: cash(sum / people) }))] : []));
  if (!still.matches) {
    $("tape").animate([{ transform: `translateY(${open ? 6 : 1.9}rem)` }, { transform: "none" }], { duration: open ? 900 : 260, easing: open ? "steps(14)" : "steps(5)" });
    $("machine").animate([{ transform: "translateY(3px)" }, { transform: "none" }], { duration: 120 });
  }
}

const action = (text, work) => el("button", { type: "button", className: "button primary", text, on: () => act(text, work) });
const STEPS = {
  join() {
    const input = el("input", { id: "pay", inputmode: "decimal", autocomplete: "off", spellcheck: "false", "aria-describedby": "pay-note" });
    if (room.mine.seat) input.value = String(room.mine.seat.pay);
    const unit = el("select", { "aria-label": "Paid by", id: "pay-unit" }, ...[["year", "a year"], ["month", "a month"], ["hour", "an hour"]].map(([value, text]) => el("option", { value, text })));
    return [
      el("h3", { text: "Seal your pay" }),
      el("p", { className: "note", id: "pay-note", text: `Your basic pay before tax, for full-time hours. It stays on this device.${room.practice ? "" : " This page makes the proof, and your wallet only sees the finished one."}` }),
      el("form", { novalidate: "", on: (event) => { event.preventDefault(); act("Seal my pay", async () => {
        const pay = yearly(input.value, unit.value);
        const { lowest, highest } = room.group;
        const fits = pay >= lowest && pay <= highest;
        input.setAttribute("aria-invalid", String(!fits));
        if (!fits) { input.focus(); throw new Expected(Number.isNaN(pay) ? "Type your pay as a number, like 58,000." : `Yearly pay has to be between ${cash(lowest)} and ${cash(highest)}.`); }
        await room.join(pay);
        return room.practice ? "Sealed. Nobody can open it, and you can’t change it." : "Sealed. You can’t change it now.";
      }); } },
      el("div", { className: "pay" }, el("label", { for: "pay", text: `Your pay in ${room.mine.currency}` }), input, unit),
      el("button", { className: "button primary", text: "Seal my pay" })),
    ];
  },
  gather() {
    const link = el("input", { readonly: "", "aria-label": "Invite link", value: `${location.href.split("#")[0]}${inviteHash(room.mine)}` });
    const copy = el("button", { type: "button", className: "button", text: "Copy", on: async () => {
      try { await navigator.clipboard.writeText(link.value); } catch { link.select(); return; }
      copy.textContent = "Copied";
      setTimeout(() => { copy.textContent = "Copy"; }, 1800);
    } });
    const missing = 3 - room.group.seats.length;
    const parts = [
      el("h3", { text: "Invite the others" }),
      el("p", { className: "note", text: "Send this link only to people who do the same job as you. Your sealed pay is stored only in this browser, and the group can’t finish without it." }),
      el("p", { className: "note" }, el("a", { href: "#mine", text: "Save a copy" }), " in case you clear it or switch devices."),
      el("div", { className: "share" }, link, copy),
    ];
    if (room.isOpener) parts.push(missing > 0 ? el("p", { className: "outcome", text: `You need at least ${plural(missing, "more person", "more people")}.` }) : action("Close the list", async () => { await room.close(); return "Closed. Nobody else can join now."; }));
    else parts.push(el("p", { className: "outcome", text: "Whoever started the group closes it when everyone has joined." }));
    return parts;
  },
  check() {
    const names = room.group.seats.map(({ sealedPay }) => seatName(sealedPay));
    const shared = sharedNames(names);
    return [
      el("h3", { text: "Say your envelope’s name" }),
      el("p", { className: "note", text: `Yours is ${names[room.number]}. In person or on a call, everyone says theirs. ${names.length} envelopes should mean ${names.length} people you know.` }),
      el("p", { className: "note", text: "If nobody claims one, stop here. A fake person makes your pay easier to work out." }),
      ...(shared.length ? [el("p", { className: "outcome bad", text: `Two envelopes are both called ${shared.join(" and ")}. Make sure each has its own person.` })] : []),
      action("Everyone’s here, add my pay", async () => {
        $("adder").scrollIntoView({ block: "nearest" });
        if (room.practice) await room.everyoneIsHere(), await room.refresh();
        await room.add();
        await update();
        if (room.practice) await room.coworkersAdd();
        return room.practice ? "" : "Added, and locked.";
      }),
    ];
  },
  wait() {
    const left = room.group.seats.filter(({ added }) => !added).map(({ sealedPay }) => seatName(sealedPay));
    return [
      el("h3", { text: "Waiting for the others" }),
      el("p", { className: "note", text: `Still to add their pay: ${left.join(", ")}. The average opens when they have, and not before.` }),
    ];
  },
  outside: () => [
    el("h3", { text: "This group is closed" }),
    el("p", { className: "note", text: "Everyone who joined is on the list, and your envelope isn’t one of them. If you joined, open the link in the browser you used then, or open the copy you saved." }),
  ],
  answer: () => [
    el("h3", { text: "The average is open" }),
    el("p", { className: "note", text: "Every lock cancelled out, and only the total was left." }),
    el("p", {}, el("a", { className: "button primary", href: "#answer", text: "See where you stand" })),
  ],
};
const cash = (amount) => money(amount, room.mine.currency);

function answer() {
  const { group, total, mine } = room;
  const pay = Number(mine.seat.pay);
  const people = group.seats.length;
  const { average, words } = standing(pay, total, people);
  $("answer-title").textContent = words;
  $("answer-note").textContent = `That’s across ${people} people. One very high or very low salary pulls an average, so treat it as the start of a conversation.`;
  const { coins } = stacks(pay, average);
  $("bars").replaceChildren(...[["You", pay, "mine"], ["Average", average, "theirs"]].map(([label, amount, className], index) => {
    const stack = el("div", { className }, el("p", { text: label }, el("b", { text: cash(amount) })));
    stack.insertAdjacentHTML("beforeend", coinStack(coins[index], !index));
    return stack;
  }));
  $("claims").replaceChildren(...CLAIMS.map((percent) => {
    const count = group.claims[percent];
    const line = el("li", {}, el("span", {}, el("b", { text: count }), ` of ${people} ${count === 1 ? "has" : "have"} proven they’re paid ${percent ? `at least ${percent}% under` : "under"} the average`));
    if (mine.spoke?.includes(percent)) line.append(el("span", { className: "done", text: "You’re one of them" }));
    else if (canClaim(pay, total, people, percent)) {
      const button = el("button", { type: "button", className: "button", text: "Add mine without my name", "aria-label": `Add mine without my name: ${percent ? `at least ${percent}% under` : "under"} the average`, on: () => speak(percent) });
      button.disabled = busy;
      line.append(button);
    }
    return line;
  }));
  $("again").hidden = !room.practice;
}

function render() {
  const { practice, group } = room;
  document.body.classList.toggle("in-group", !practice);
  $("hero").hidden = $("real").hidden = !practice;
  $("room-title").textContent = practice ? "Pay day" : "Your group";
  $("room-note").textContent = practice
    ? "Five made-up coworkers have sealed their pay. Add yours to open the average. The real contract runs here in your browser, and nothing is sent anywhere."
    : `This is a real group on Midnight’s Preview testnet. It accepts yearly pay from ${cash(group.lowest)} to ${cash(group.highest)}. The app has had no outside security audit.`;
  envelopes(room);
  adder(room);
  const now = phase(room);
  const key = [now, now === "join" ? "" : group.seats.length, now === "wait" ? group.added : ""].join();
  if (key !== shown) $("step").replaceChildren(...STEPS[now]());
  shown = key;
  for (const button of $("step").querySelectorAll("button.primary")) button.disabled = busy;
  $("answer").hidden = now !== "answer";
  if (now === "answer") { say("outcome"); answer(); }
  return now;
}

/** Reads the group again and shows what changed. */
async function update() {
  const mine = room;
  await mine.refresh();
  if (mine === room) render();
}

async function act(label, work) {
  if (busy) return;
  const mine = room;
  const before = phase(mine);
  busy = true;
  render();
  let result = "", bad = false;
  say("outcome");
  try {
    if (!mine.practice) {
      say("outcome", "Connecting to your wallet…");
      reply = "outcome";
      await connect("wallets");
      say("outcome", PROVING);
    }
    result = await work();
    await mine.refresh();
  } catch (error) { bad = true; result = explain(error); }
  busy = false;
  if (mine !== room) return;
  say("outcome", result, bad);
  if (!mine.practice) showMine();
  const now = render();
  if (now === "answer" && before !== "answer") { await pause(1500); if (mine === room) show("answer"); }
}

async function speak(percent) {
  if (busy) return;
  const mine = room;
  busy = true;
  answer();
  let result = "Counted. Nobody can tell it was you.", bad = false;
  try {
    if (!mine.practice) {
      say("speak-outcome", "Connecting to your wallet…");
      reply = "speak-outcome";
      await connect("wallets");
      say("speak-outcome", mine.group.stage === "done" ? PROVING : "Your wallet will ask twice: once to put the average on the network, once to speak up.");
    }
    await mine.speakUp(percent);
    await mine.refresh();
  } catch (error) { bad = true; result = explain(error); }
  busy = false;
  if (mine !== room) return;
  render();
  say("speak-outcome", result, bad);
}

async function enter(next) {
  room = next;
  shown = undefined;
  busy = false;
  say("outcome");
  say("speak-outcome");
  $("wallets").replaceChildren();
  $("envelopes").replaceChildren();
  digits = "";
  render();
}

const practice = async () => {
  $("desk").hidden = false;
  const next = await openPractice(async () => { await update(); await pause(560); });
  await enter(next);
};
$("again").addEventListener("click", async () => { await practice(); show("room"); });

/** Opens the group an invite link names. */
async function visit(invited) {
  const next = new Room(backend, recall(invited, localStorage), localStorage);
  document.body.classList.add("in-group");
  $("hero").hidden = $("real").hidden = true;
  $("room-title").textContent = "Your group";
  $("room-note").textContent = "Reading the group from the test network…";
  $("desk").hidden = true;
  $("answer").hidden = true;
  try {
    if (!await next.refresh()) throw new Error("no such group");
  } catch {
    $("room-note").textContent = "This group can’t be read right now. Check the link, or try again in a minute.";
    showMine();
    return;
  }
  $("desk").hidden = false;
  await enter(next);
  showMine();
  if (phase(next) === "answer") show("answer");
}
setInterval(() => { if (room && !room.practice && !busy && !document.hidden) update().catch(() => {}); }, 10_000);

// ---- Your groups, and a locked copy of them -------------------------------------------------

/** Where a kept group stands, for the person who kept it. */
function news(group, seat) {
  const number = seat ? seatNumber(group, seat) : -1;
  const sealed = group.seats.length, left = sealed - group.added;
  if (group.stage === "seating") return number < 0 ? "You haven’t sealed your pay yet" : `${plural(sealed, "envelope")} sealed so far`;
  if (number < 0) return "Closed without your envelope";
  if (!group.seats[number].added) return "Waiting for you to add your pay";
  return left ? `Waiting for ${plural(left, "person", "people")} to add their pay` : "The average is open";
}

async function showMine() {
  let all = {};
  try { all = savedGroups(localStorage); } catch { /* this browser keeps nothing */ }
  const ids = Object.keys(all).sort((a, b) => (all[b].at ?? 0) - (all[a].at ?? 0));
  $("save-copy").hidden = $("to-mine").hidden = !ids.length;
  const note = (text) => { $("mine-note").textContent = text; };
  if (!ids.length) { $("mine-list").replaceChildren(); return note("Groups you start or join are listed here, so you can come back to them."); }
  let state;
  try { state = await readContract(run.address); } catch { return note("Your groups are still saved, but the test network can’t be reached right now."); }
  const rows = ids.flatMap((id) => {
    const group = readGroup(state, fromHex(id));
    if (!group) return []; // Started, but never reached the network.
    const mine = unpack(id, all[id]);
    const number = mine.seat ? seatNumber(group, mine.seat) : -1;
    const name = number >= 0 ? `You’re ${seatName(group.seats[number].sealedPay)}` : mine.opener ? "You started it" : "Not joined";
    const limits = `${money(group.lowest, mine.currency)} to ${money(group.highest, mine.currency)}`;
    const here = room && !room.practice && toHex(room.mine.id) === id;
    return [el("li", {},
      el("span", {}, el("b", { text: name }), el("small", { text: `${mine.at ? `${new Date(mine.at).toLocaleDateString("en-US", { dateStyle: "medium" })}, ` : ""}${limits}` })),
      el("span", { text: news(group, mine.seat) }),
      here ? el("span", { className: "done", text: "Open above" }) : el("a", { className: "button", href: `${location.pathname}${inviteHash(mine)}`, "aria-label": `Open the group: ${name}, ${limits}`, text: "Open" }))];
  });
  $("mine-list").replaceChildren(...rows);
  note(rows.length ? "Kept in this browser only." : "None of the groups saved in this browser are on the test network.");
}

async function copying(form, working, work) {
  if (busy) return;
  const button = form.querySelector("button");
  busy = button.disabled = true;
  say("copy-outcome", working);
  let result, bad = false;
  try { result = await work(); } catch (error) { bad = true; result = explain(error); }
  busy = button.disabled = false;
  say("copy-outcome", result, bad);
}

$("save-copy").addEventListener("submit", (event) => {
  event.preventDefault();
  copying(event.target, "Locking your copy…", async () => {
    const file = await lockCopy(savedGroups(localStorage), $("save-password").value);
    const href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
    el("a", { href, download: `underpaid-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
    event.target.reset();
    return "Saved to your downloads. Nobody can reset the password, so keep it somewhere safe.";
  });
});
$("open-copy").addEventListener("submit", (event) => {
  event.preventDefault();
  copying(event.target, "Opening your copy…", async () => {
    const [file] = $("copy-file").files;
    if (!file) throw new Expected("Pick the file you saved.");
    const copy = await openCopy(await file.text(), $("open-password").value);
    let state;
    try { state = await readContract(run.address); } catch { throw new Expected("The test network can’t be reached right now. Try again in a minute."); }
    const joined = (id, seat) => {
      const group = readGroup(state, fromHex(id));
      return Boolean(group) && seatNumber(group, { secret: fromHex(seat.secret), pay: BigInt(seat.pay) }) >= 0;
    };
    const all = mergeGroups(savedGroups(localStorage), copy, joined);
    for (const id of Object.keys(copy)) keepGroup(localStorage, id, all[id]);
    event.target.reset();
    if (room && !room.practice) await visit(readInvite(location.hash) ?? room.mine);
    else await showMine();
    return "Your groups are back.";
  });
});

// ---- Starting a real group ------------------------------------------------------------------

$("open-money").append(...CURRENCIES.map((code) => el("option", { value: code, text: code })));
$("open-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  const [lowest, highest] = ["open-low", "open-high"].map((id) => yearly($(id).value));
  if (!(lowest >= 1 && highest > lowest && highest <= MOST_PAY)) {
    say("open-outcome", "The highest pay has to be above the lowest, both as plain numbers.", true);
    return;
  }
  busy = true;
  $("open-button").disabled = true;
  try {
    say("open-outcome", "Connecting to your wallet…");
    reply = "open-outcome";
    await connect("open-wallets");
    say("open-outcome", PROVING);
    const next = await Room.open(backend, { lowest, highest, currency: $("open-money").value }, localStorage);
    history.pushState(null, "", inviteHash(next.mine));
    say("open-outcome");
    busy = false;
    await visit(next.mine);
    show("room");
  } catch (error) { say("open-outcome", explain(error), true); showMine(); }
  busy = false;
  $("open-button").disabled = false;
});

// Links within the page scroll without touching the address, which may hold an invite.
document.addEventListener("click", (event) => {
  const link = event.target.closest?.('a[href^="#"]');
  if (!link) return;
  event.preventDefault();
  show(link.hash.slice(1));
});

// ---- Copying tip addresses ---------------------------------------------------------------------

document.addEventListener("click", async ({ target }) => {
  const copy = target.closest?.("[data-copy]");
  if (!copy) return;
  try { await navigator.clipboard.writeText($(copy.dataset.copy).textContent); } catch { return; }
  copy.textContent = "Copied";
  $("copied").textContent = "Copied";
  setTimeout(() => { copy.textContent = "Copy"; $("copied").textContent = ""; }, 1800);
});

// ---- Start -----------------------------------------------------------------------------------------

async function route() {
  const invited = readInvite(location.hash);
  if (invited) return visit(invited);
  if (!room || !room.practice) await practice();
  showMine();
}
globalThis.addEventListener("hashchange", async () => { await route(); if (readInvite(location.hash)) show("room"); });
globalThis.addEventListener("popstate", route);
await route();
$("open-button").disabled = false;

try {
  const groups = readGroups(await readContract(run.address));
  const example = groups.find(({ id }) => id === run.group);
  const people = example.seats.length;
  const day = new Date(run.date).toLocaleDateString("en-US", { dateStyle: "long" });
  $("net-status").textContent = `On ${day}, ${people} test salaries went in with real proofs, and only their average came out: ${money(example.total / people, "USD")}. This is what the contract holds right now.`;
  $("net-claims").replaceChildren(
    el("li", {}, el("span", {}, el("b", { text: groups.length }), groups.length === 1 ? "group so far" : "groups so far")),
    ...CLAIMS.filter((percent) => example.claims[percent]).map((percent) => el("li", {}, el("span", {}, el("b", { text: example.claims[percent] }), `of ${people} proved they’re paid ${percent ? `at least ${percent}% under` : "under"} the average`))),
  );
} catch {
  $("net-status").textContent = "The test network can’t be reached right now. Try again later.";
}
$("net-address").hidden = false;
$("net-address").replaceChildren("Nobody can change this contract’s rules, including us. Contract ", el("code", { text: run.address }));
