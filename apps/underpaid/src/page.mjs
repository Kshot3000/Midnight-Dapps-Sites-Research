import run from "../live/last-run-preview.json";
import { INDEXER, INDEXER_WS, readContract } from "./chain.mjs";
import { CLAIMS, readGroup, readGroups, seatNumber } from "./contract.mjs";
import { fromHex, toHex } from "./hex.mjs";
import { CopyError, keepGroup, lockCopy, mergeGroups, openCopy, savedGroups, unpack } from "./keep.mjs";
import { seatName, sharedNames } from "./names.mjs";
import { canClaim, CURRENCIES, money, MOST_PAY, standing, yearly } from "./pay.mjs";
import { openPractice } from "./practice.mjs";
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

// ---- What went wrong, in words -----------------------------------------------------

class Expected extends Error {}
const REASONS = [
  [/outside the range/, "That pay is outside the limits this group accepts."],
  [/closed to new people/, "The group closed before you could join."],
  [/invite is not for this group/, "This invite doesn’t open this group. Ask for the link again."],
  [/already spoken up|already added/, "That is already done."],
  [/not the pay you sealed/, "That isn’t the pay you sealed when you joined."],
  [/Insufficient|InsufficientFunds|dust/i, "Your wallet has too little test DUST for the fee. Hold test NIGHT from the Preview faucet and wait for it to make some."],
];
function explain(error) {
  const parts = [];
  for (let at = error; at && parts.length < 8; at = at.cause) parts.push(at.code ?? "", at.reason ?? "", at.message ?? String(at));
  const all = parts.join(" ");
  if (error instanceof Expected || error instanceof CopyError) return error.message;
  if (/Rejected|declined|denied/i.test(all)) return "Your wallet did not go ahead, so nothing was sent.";
  console.warn(error);
  return REASONS.find(([pattern]) => pattern.test(all))?.[1] ?? "That didn’t go through. Someone may have acted at the same moment, so try again.";
}

// ---- The wallet, for real groups ------------------------------------------------------

let connected;
const backend = {
  ledger: () => readContract(run.address),
  async call(...args) { return (await connected).call(...args); },
};
const wallets = () => Object.values(globalThis.midnight ?? {}).filter((wallet) => typeof wallet?.connect === "function");

/** Connects a wallet once. Asks which when there are several, with buttons in `place`. */
async function connect(place) {
  if (connected) return connected;
  const found = wallets();
  if (!found.length) throw new Expected("No Midnight wallet found in this browser. Install Lace or 1AM, set it to the Preview testnet and reload this page.");
  const wallet = found.length === 1 ? found[0] : await new Promise((resolve) => {
    $(place).replaceChildren(...found.map((item) => el("button", { type: "button", className: "button", text: `Use ${String(item.name || "this wallet").slice(0, 40)}`, on: () => { $(place).replaceChildren(); resolve(item); } })));
    $(place).firstChild.focus();
  });
  const attempt = (async () => {
    let api;
    try { api = await wallet.connect("preview"); } catch (cause) { throw new Expected("Your wallet did not connect. Set it to the Preview testnet and try again.", { cause }); }
    const { networkId } = await api.getConfiguration();
    if (networkId !== "preview") throw new Expected(`Your wallet is on ${networkId}. Switch it to the Preview testnet first.`);
    if (typeof api.getProvingProvider !== "function") throw new Expected("This wallet can’t make proofs for web pages yet. Update it, or try another one.");
    const { openWithWallet } = await import("./wallet.mjs");
    return openWithWallet(api, { address: run.address, indexer: INDEXER, indexerWS: INDEXER_WS, proofs: new URL("./zk", location.href.split("#")[0]).href });
  })();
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

function envelopes({ group, number }) {
  const names = group.seats.map(({ sealedPay }) => seatName(sealedPay));
  const list = $("envelopes");
  const seats = names.map((name, index) => {
    const node = list.querySelector(`[data-seat="${index}"]`) ?? el("li", { "data-seat": index }, el("div", { className: "envelope" }, el("span", { className: "name" })));
    node.firstChild.classList.toggle("you", index === number);
    node.querySelector(".name").textContent = name;
    node.querySelector(".name").toggleAttribute("aria-current", index === number);
    if (group.seats[index].added && !node.querySelector(".stamp")) node.firstChild.append(el("span", { className: "stamp", text: "Added" }));
    return node;
  });
  if (group.stage === "seating" && number < 0) seats.push(el("li", {}, el("div", { className: "empty", text: "Yours" })));
  list.replaceChildren(...seats);
  $("seats-title").textContent = group.stage === "seating" ? `${plural(names.length, "envelope")} sealed` : `${group.added} of ${names.length} added`;
}

const action = (text, work) => el("button", { type: "button", className: "button primary", text, on: () => act(text, work) });
const STEPS = {
  join() {
    const input = el("input", { id: "pay", inputmode: "decimal", autocomplete: "off", spellcheck: "false", "aria-describedby": "pay-note" });
    if (room.mine.seat) input.value = String(room.mine.seat.pay);
    const unit = el("select", { "aria-label": "Paid by", id: "pay-unit" }, ...[["year", "a year"], ["month", "a month"], ["hour", "an hour"]].map(([value, text]) => el("option", { value, text })));
    return [
      el("h3", { text: "Seal your pay" }),
      el("p", { className: "note", id: "pay-note", text: `Your basic pay before tax, for full-time hours. ${room.practice ? "It stays on this device." : "It never goes on the network. Your wallet makes the proof, so it handles the number."}` }),
      ...(room.practice ? [] : [el("p", { className: "note", text: "Some wallets send this work to their own server, which would then see your pay. If yours has the choice, set it to make proofs on your own computer first." })]),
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
  const most = Math.max(pay, average);
  $("bars").replaceChildren(...[["You", pay, "mine"], ["Average", average, ""]].map(([label, amount, className]) => {
    const bar = el("span", { text: cash(amount) });
    bar.style.setProperty("--share", 100 * amount / most);
    return el("div", { className }, label, bar);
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
  $("room-title").textContent = practice ? "Try it" : "Your group";
  $("room-note").textContent = practice
    ? "Five made-up coworkers have sealed their pay. Add yours to open the average. The real contract runs here in your browser, and nothing is sent anywhere."
    : `This is a real group on Midnight’s Preview testnet. It accepts yearly pay from ${cash(group.lowest)} to ${cash(group.highest)}. The app has had no outside security audit.`;
  envelopes(room);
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
  try {
    if (!mine.practice) {
      say("outcome", "Connecting to your wallet…");
      await connect("wallets");
      say("outcome", "Approve it in your wallet. Making the proof and sending it takes a minute or two.");
    }
    result = await work();
    await mine.refresh();
  } catch (error) { bad = true; result = explain(error); }
  busy = false;
  if (mine !== room) return;
  say("outcome", result, bad);
  if (!mine.practice) showMine();
  const now = render();
  if (now === "answer" && before !== "answer") show("answer");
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
      await connect("wallets");
      say("speak-outcome", mine.group.stage === "done" ? "Approve it in your wallet. This takes a minute or two." : "Your wallet will ask twice: once to put the average on the network, once to speak up.");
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
  render();
}

const practice = async () => {
  $("desk").hidden = false;
  const next = await openPractice(async () => { await update(); await pause(380); });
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
    await connect("open-wallets");
    say("open-outcome", "Approve it in your wallet. Making the proof and sending it takes a minute or two.");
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
