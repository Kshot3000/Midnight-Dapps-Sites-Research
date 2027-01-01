import { barFor, answerTag, BARS, readLedger, receiptFingerprint, emailDigest, sealEntry } from "./contract.mjs";
import { barRange, middleBar, money, standing } from "./compare.mjs";
import { EmailError, readEmail, readReceipt } from "./email.mjs";
import { month, openPerson, openShop, shops } from "./practice.mjs";
import { readContract } from "./chain.mjs";
import run from "../live/last-run-preview.json";

const $ = (id) => document.getElementById(id);
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const short = (bytes) => `${hex(bytes).slice(0, 8)}…${hex(bytes).slice(-4)}`;
function el(tag, { text, className, ...attributes } = {}, ...children) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

// ---- The picture: one paper slip per person, stacked by price ---------------

/** counts: people per range. mine: the range that holds your slip, or -1. */
function slips(node, counts, mine = -1) {
  const tallest = Math.max(...counts, 1);
  node.style.setProperty("--tallest", tallest);
  node.replaceChildren(...counts.map((count, bar) => {
    const column = el("div", { className: "column" });
    for (let index = 0; index < count; index += 1) column.append(el("i", { className: bar === mine && index === count - 1 ? "slip you" : "slip" }));
    return column;
  }));
}

function chart(node, comparison, mine = -1) {
  const plot = el("div", { className: "plot" });
  slips(plot, comparison.counts, mine);
  if (mine >= 0) plot.children[mine].append(el("b", { text: "You" }));
  const middle = Math.floor(BARS / 2);
  const axis = el("div", { className: "axis", "aria-hidden": "true" },
    el("span", { text: money(comparison.lowCents) }), el("span", { text: money(comparison.lowCents + middle * comparison.stepCents) }),
    el("span", { text: `${money(comparison.lowCents + (BARS - 1) * comparison.stepCents)}+` }));
  const summary = comparison.counts.flatMap((count, bar) => count ? [`${barRange(comparison, bar)}: ${count}`] : []).join(". ");
  plot.setAttribute("role", "img");
  plot.setAttribute("aria-label", `People by price paid. ${summary}.`);
  node.replaceChildren(plot, axis);
}

slips($("crowd"), [1, 2, 4, 6, 7, 5, 4, 2, 1, 2, 1], 9);
$("crowd").children[9].append(el("b", { text: "You" }));

// The wall of cans in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./cans.mjs").then(({ openCans }) => openCans($("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}

// ---- Practice ----------------------------------------------------------------

const worlds = new Map(); // One contract per shop, kept while the page is open.
const people = new Map(); // Your side of each shop.
let shop;

const mineIn = (which) => people.get(which.domain);
const button = (id, { disabled, text }) => { $(id).disabled = disabled; if (text) $(id).textContent = text; };
function outcome(id, text = "", bad = false) {
  $(id).textContent = text;
  $(id).classList.toggle("bad", bad);
}
const world = (which) => {
  if (!worlds.has(which.domain)) worlds.set(which.domain, openShop(which));
  return worlds.get(which.domain);
};

function publicFacts(me) {
  const facts = [];
  if (me.added) facts.push(`${shop.name} signed a receipt`, `The receipt’s fingerprint, ${short(me.fingerprint)}`, `A sealed entry, ${short(me.entry)}`);
  if (me.counted) facts.push(`Someone paid ${barRange(shop, me.bar)}`, `A one-time tag, ${short(me.countTag)}`);
  if (me.joined) facts.push(`One more person paid over ${money(me.overCents)}`, `Another one-time tag, ${short(me.claimTag)}`);
  return facts.length ? facts : ["Nothing yet"];
}

async function render() {
  const which = shop;
  const me = mineIn(which);
  $("paper-shop").textContent = which.name;
  $("paper-date").textContent = new Date(`${me.receipt.date}T12:00:00`).toLocaleDateString("en-US", { dateStyle: "long" });
  $("paper-item").textContent = which.label;
  $("paper-number").textContent = `Receipt ${me.receipt.number}`;
  const edited = me.typed !== me.receipt.cents;
  if (document.activeElement !== $("price")) $("price").value = (me.typed / 100).toFixed(2);
  $("price").disabled = me.added;
  $("receipt").classList.toggle("edited", edited);
  $("paper-signed").textContent = edited ? "The shop’s signature doesn’t match this price" : `Signed by ${which.domain}`;
  $("edit-note").hidden = me.added || edited;
  $("restore").hidden = !edited;

  $("step-add").classList.toggle("done", me.added);
  $("step-count").classList.toggle("done", me.counted);
  $("step-claim").classList.toggle("done", me.joined);
  button("add", { disabled: me.busy || me.added });
  button("count", { disabled: me.busy || !me.added || me.counted });
  $("count-text").textContent = `Add your price to the ${which.others.length} others for the same thing in ${new Date(`${month}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" })}. Only the price range shows.`;

  $("public-list").replaceChildren(...publicFacts(me).map((text) => el("li", { text })));
  $("private-list").replaceChildren(...[
    "Your name and email address", `Your exact price${me.added ? `, ${money(me.receipt.cents)}` : ""}`, "Your receipt number and what you bought",
    ...(me.added ? ["Which sealed entry was compared or joined a claim"] : []),
  ].map((text) => el("li", { text })));

  const ready = worlds.has(which.domain) ? await world(which) : undefined;
  if (shop !== which) return;
  const over = ready && money(ready.overCents);
  const qualifies = ready && me.receipt.cents > ready.overCents;
  $("claim-text").textContent = ready
    ? `Others are proving they paid over ${over}. ${qualifies ? "You can join them and stay anonymous." : "You paid less than that, so this claim isn’t yours to join."}`
    : "People who paid too much can prove it as a group and stay anonymous.";
  button("claim", { disabled: me.busy || !me.counted || me.joined || !qualifies });

  $("answer").hidden = !me.counted;
  if (!me.counted) return;
  const state = readLedger(ready.contract.ledger());
  const comparison = state.comparisons[0];
  const place = standing(comparison.counts, me.bar);
  $("answer-title").textContent = place.percentAbove >= 50 ? `You paid more than ${place.percentAbove}% of people` : `${place.percentBelow}% of people paid more than you`;
  $("answer-note").textContent = `You paid ${money(me.receipt.cents)}. The middle person paid ${barRange(comparison, middleBar(comparison.counts))}.`;
  chart($("chart"), comparison, me.bar);
  const claim = state.claims[0];
  const proven = claim.supporters >= claim.needed;
  $("claim-bar").hidden = false;
  $("claim-bar").classList.toggle("proven", proven);
  $("claim-count").textContent = proven
    ? `Proven: ${claim.supporters} people paid over ${money(claim.overCents)}. Nobody knows who.`
    : `${claim.supporters} of ${claim.needed} people have proven they paid over ${money(claim.overCents)}`;
  $("claim-slips").replaceChildren(...Array.from({ length: claim.needed }, (_, index) => el("i", { className: index >= claim.supporters ? "slip empty" : me.joined && index === claim.supporters - 1 ? "slip you" : "slip" })));
}

const REASONS = [
  [/did not sign this email/, "Refused. The shop never signed that price."],
  [/already been/, "Refused. This receipt has already been used."],
];
async function act(id, working, work) {
  const me = mineIn(shop);
  const target = shop;
  me.busy = true;
  outcome(id, working);
  await render();
  let message;
  let bad = false;
  try { message = await work(me, await world(target)); } catch (error) {
    bad = true;
    message = REASONS.find(([pattern]) => pattern.test(error.message))?.[1] ?? "That didn’t work. Reload the page and try again.";
    if (!REASONS.some(([pattern]) => pattern.test(error.message))) console.warn(error);
  }
  me.busy = false;
  if (shop !== target) return;
  outcome(id, message, bad);
  await render();
}

$("add").addEventListener("click", () => act("add-outcome", "Checking the signature…", async (me, { contract, id }) => {
  const dollars = (cents) => `${String(Math.floor(cents / 100)).padStart(4, "0")}.${String(cents % 100).padStart(2, "0")}`;
  const raw = me.typed === me.receipt.cents ? me.raw : me.raw.replace(`$${dollars(me.receipt.cents)}`, `$${dollars(me.typed)}`);
  const person = raw === me.raw ? me.person : await openPerson(raw);
  await contract.call("addReceipt", person, id);
  me.added = true;
  me.fingerprint = receiptFingerprint(emailDigest(person.email.signedHeaders));
  me.entry = sealEntry(person.secret, person.details);
  return "The signature is real. Your receipt is in, sealed.";
}));
$("count").addEventListener("click", async () => {
  await act("count-outcome", "Comparing…", async (me, { contract, comparison }) => {
    me.bar = barFor(me.receipt.cents, shop);
    await contract.call("countPrice", me.person, comparison, BigInt(me.bar));
    me.countTag = answerTag(me.person.secret, comparison);
    me.counted = true;
    return "Counted. Your answer is below.";
  });
  $("answer").focus({ preventScroll: true });
  $("answer").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});
$("claim").addEventListener("click", () => act("claim-outcome", "Joining…", async (me, { contract, claim, overCents }) => {
  await contract.call("joinClaim", me.person, claim);
  me.claimTag = answerTag(me.person.secret, claim);
  me.overCents = overCents;
  me.joined = true;
  return "You’re in. That was the last person the claim needed.";
}));

$("price").addEventListener("input", () => {
  const me = mineIn(shop);
  const typed = Math.round(Number($("price").value.replace(/[$,\s]/g, "")) * 100);
  if (!Number.isFinite(typed) || typed < 0 || typed > 999_999) return;
  me.typed = typed;
  outcome("add-outcome");
  render();
});
$("price").addEventListener("blur", () => render());
$("restore").addEventListener("click", () => { mineIn(shop).typed = mineIn(shop).receipt.cents; outcome("add-outcome"); $("price").focus(); $("price").value = (mineIn(shop).typed / 100).toFixed(2); render(); });

async function choose(next) {
  if (!people.has(next.domain)) {
    const person = await openPerson(next.you);
    people.set(next.domain, { raw: next.you, person, receipt: person.receipt, typed: person.receipt.cents, added: false, counted: false, joined: false, busy: false });
  }
  shop = next;
  $("price").blur();
  for (const id of ["add-outcome", "count-outcome", "claim-outcome"]) outcome(id);
  await render();
  await world(next);
  if (shop === next) await render();
}
for (const [index, item] of shops.entries()) {
  const input = el("input", { type: "radio", name: "shop", id: `shop-${index}` });
  input.checked = index === 0;
  input.addEventListener("change", () => choose(item));
  $("shops").append(el("label", {}, input, item.kind));
}
await choose(shops[0]);

// ---- Your own email --------------------------------------------------------------

const KEY_NOTE = "This check doesn’t compare the signature with the shop’s published key. Only the contract does that.";

$("own").addEventListener("change", async () => {
  const [file] = $("own").files;
  $("own").value = "";
  if (!file) return;
  if (file.size > 5_000_000) { outcome("own-outcome", "That file is too big to be a receipt email.", true); return; }
  try {
    const email = await readEmail(new Uint8Array(await file.arrayBuffer()));
    if (!email.bodyMatches) throw new EmailError(`The text of this email isn’t exactly what ${email.shop} signed. Somebody may have changed it, or your mail program did when it saved it. Try “Download original” or “Save as” instead of forwarding or copying it.`);
    try { readReceipt(email); } catch {
      outcome("own-outcome", `This is the right kind of email. It carries ${email.shop}’s own signature and its text still matches. SamePrice can’t prove it yet, because it isn’t in the fixed layout the proof needs. ${KEY_NOTE}`);
      return;
    }
    outcome("own-outcome", `This is a receipt from ${email.shop} in a layout SamePrice can prove. ${KEY_NOTE}`);
  } catch (error) {
    outcome("own-outcome", error instanceof EmailError ? error.message : "This file could not be read as an email.", true);
  }
});

// ---- Copying tip addresses ---------------------------------------------------------

document.addEventListener("click", async ({ target }) => {
  const copy = target.closest?.("[data-copy]");
  if (!copy) return;
  try { await navigator.clipboard.writeText($(copy.dataset.copy).textContent); } catch { return; }
  copy.textContent = "Copied";
  $("copied").textContent = "Copied";
  setTimeout(() => { copy.textContent = "Copy"; $("copied").textContent = ""; }, 1800);
});

// ---- The test network ----------------------------------------------------------------

try {
  const state = await readContract(run.address);
  const day = new Date(run.date).toLocaleDateString("en-US", { dateStyle: "long" });
  $("net-status").textContent = `${state.receipts} signed receipts were added with real proofs on ${day}. This is what the contract holds right now.`;
  $("net-comparisons").replaceChildren(...state.comparisons.map((comparison) => {
    const known = shops.find(({ domain }) => domain === comparison.shop);
    const claim = state.claims.find((entry) => hex(entry.comparison) === hex(comparison.id));
    const graph = el("div", { className: "chart" });
    chart(graph, comparison);
    return el("article", {}, el("h3", { text: `${known?.label ?? comparison.item} at ${known?.name ?? comparison.shop}` }), graph,
      ...(claim ? [el("p", { text: claim.supporters >= claim.needed ? `Proven: ${claim.supporters} people paid over ${money(claim.overCents)}.` : `${claim.supporters} of ${claim.needed} people have proven they paid over ${money(claim.overCents)}.` })] : []));
  }));
} catch {
  $("net-status").textContent = "The test network can’t be reached right now. Try again later.";
}
$("net-address").hidden = false;
$("net-address").replaceChildren("Contract ", el("code", { text: run.address }));
