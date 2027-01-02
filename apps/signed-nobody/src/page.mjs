import { hex } from "./contract.mjs";
import { COMPANY, openPractice, READER, YOU } from "./practice.mjs";
import { EmailError, missing, readEmail } from "./email.mjs";
import { openWith } from "./seal.mjs";
import { readContract } from "./chain.mjs";

const runs = import.meta.glob("../live/last-run-preview.json", { eager: true, import: "default" });
const run = Object.values(runs)[0];

const $ = (id) => document.getElementById(id);
const short = (bytes) => `${hex(bytes).slice(0, 8)}…${hex(bytes).slice(-4)}`;
function el(tag, { text, className } = {}, ...children) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  node.append(...children);
  return node;
}
function outcome(node, text = "", bad = false) {
  node.textContent = text;
  node.classList.toggle("bad", bad);
}

// The crowd in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./crowd.mjs").then(({ openCrowd }) => openCrowd($("hero"))).catch((error) => {
    console.warn("The 3D opening could not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

// ---- Practice ----------------------------------------------------------------

const world = openPractice();
let practice;

function showMail() {
  const { subject } = practice.email;
  const at = subject.indexOf(practice.number);
  $("mail-from").textContent = `${YOU.name} <${YOU.work}>`;
  $("mail-to").textContent = YOU.home;
  $("mail-subject").replaceChildren(subject.slice(0, at), el("mark", { text: practice.number }), subject.slice(at + practice.number.length));
}

const row = (name, ...value) => el("div", {}, el("dt", { text: name }), el("dd", {}, ...value));
const letter = ({ fromReader, text }, side) => el("article", { className: (side === "reader") === fromReader ? "ours" : "theirs" },
  el("h4", { text: fromReader ? READER : side === "reader" ? `Somebody at ${COMPANY}` : "You" }), text);

async function render() {
  const found = practice.found();
  const sent = Boolean(found);
  const letters = await practice.letters();
  const published = await practice.published();
  $("report-form").hidden = sent;
  $("your-letters").hidden = $("add-form").hidden = !sent;
  $("your-letters").replaceChildren(...letters.map((item) => letter(item, "you")));
  $("reader-empty").hidden = sent;
  $("reader-open").hidden = !sent;
  $("reader-letters").replaceChildren(...letters.map((item) => letter(item, "reader")));
  $("front").hidden = !published;
  if (published && !$("front").childElementCount) $("front").append(el("p", { className: "front-name", text: READER }), el("p", { className: "front-line" }, el("span", { text: "Late edition" }), el("span", { text: "Practice copy" })),
    el("h4", { text: "“Somebody who works there” speaks up" }), el("p", { className: "front-text", text: published }), el("p", { className: "front-by" }, "By ", el("i"), el("span", { className: "visually-hidden", text: "a name that isn’t shown" })));
  $("publish").hidden = !found?.mayPublish || Boolean(published);
  if (!sent) { $("public-record").replaceChildren(row("Reports", "None yet")); return; }
  $("public-record").replaceChildren(
    row("Report", short(found.tag)),
    row("Comes from", `Somebody at ${found.company}`),
    row("Who", el("i"), el("span", { className: "visually-hidden", text: "Not shown" })),
    row("Written to", found.reader),
    row("May be published", found.mayPublish ? "Yes" : "No"),
    row(letters.length === 1 ? "Sealed letter" : `${letters.length} sealed letters`, published ? "The first one is open" : `${found.messages[0].letter.slice(0, 72)}…`),
    ...(published ? [row("Published", published)] : []),
  );
}

const trouble = (error) => { console.warn(error); return "That didn’t work. Reload the page and try again."; };
/** Keeps the buttons of one form still while the contract runs. */
async function act(button, status, working, work) {
  button.disabled = true;
  outcome(status, working);
  try {
    const message = await work();
    await render();
    outcome(status, message);
  } catch (error) { outcome(status, trouble(error), true); }
  button.disabled = false;
}

$("report-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  act($("send"), $("send-outcome"), "Checking your company’s signature…", async () => {
    // Black out the name before anything leaves the desk.
    $("report-form").classList.add("struck");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) await new Promise((done) => setTimeout(done, 900));
    await practice.send(text, $("may-publish").checked);
    return `Sent. The contract knows it comes from somebody at ${COMPANY}, and that is all it was told.`;
  });
});
for (const [form, field, status, work] of [
  ["add-form", "add-text", "send-outcome", async (text) => { await practice.add(text); return "Added. Only you could do that, because only you have the secret."; }],
  ["answer-form", "answer-text", "reader-outcome", async (text) => { await practice.answer(text); return "Answered. Only the person who wrote the report can open it."; }],
]) {
  $(form).addEventListener("submit", (event) => {
    event.preventDefault();
    const text = $(field).value.trim();
    if (!text) return;
    act($(form).querySelector("button"), $(status), "Sealing it…", async () => {
      const message = await work(text);
      $(field).value = "";
      return message;
    });
  });
}
$("publish").addEventListener("click", () => act($("publish"), $("reader-outcome"), "Publishing…", async () => {
  await practice.publish();
  return "Published. Anyone can check that these are the words that were sent.";
}));

const REFUSALS = {
  customer: [/belongs to somebody else/, "Refused. The email is real, but the number in it isn’t theirs."],
  answered: [/Only letters and spaces/, "Refused. The subject starts with “Re:”, so it is an answer to somebody outside."],
  edited: [/did not sign/, "Refused. Harbor Foods never signed that subject."],
  rival: [/did not sign/, "Refused. The signature isn’t from Harbor Foods."],
};
$("cheats").addEventListener("click", async ({ target }) => {
  const kind = target.dataset?.cheat;
  if (!kind) return;
  const status = target.nextElementSibling;
  target.disabled = true;
  target.closest("li").classList.remove("refused");
  outcome(status, "Checking…");
  try {
    await (await world).cheat(kind);
    outcome(status, "This should have been refused. Please report it.", true);
  } catch (error) {
    const [pattern, text] = REFUSALS[kind];
    outcome(status, pattern.test(error.message) ? text : trouble(error), true);
    target.closest("li").classList.toggle("refused", pattern.test(error.message));
  }
  target.disabled = false;
});

// ---- Your own email --------------------------------------------------------------

const KEY_NOTE = "This check doesn’t compare the signature with the company’s published key. Only the contract does that.";

$("own").addEventListener("change", async () => {
  const [file] = $("own").files;
  $("own").value = "";
  if (!file) return;
  if (file.size > 25_000_000) { outcome($("own-outcome"), "That file is too big. Pick an email without attachments.", true); return; }
  try {
    const email = readEmail(await file.text());
    const extra = missing(email.signed.length);
    outcome($("own-outcome"), extra
      ? `Yes, it could. ${email.company} signs its email in a way the proof can check. The subject would have to be ${extra} letters longer, which is normal. ${KEY_NOTE}`
      : `Yes, it could. ${email.company} signs its email in a way the proof can check, and this one even has the right size. ${KEY_NOTE}`);
  } catch (error) {
    outcome($("own-outcome"), error instanceof EmailError ? error.message : "This file could not be read as an email.", true);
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

async function showNetwork() {
  try {
    const { reports } = await readContract(run.address);
    const open = reports.filter(({ key }) => key);
    const day = new Date(run.date).toLocaleDateString("en-US", { dateStyle: "long" });
    $("net-status").textContent = `${reports.length} practice reports were sent with real proofs on ${day}. ${open.length} have been published. The rest stay sealed.`;
    // The contract can't check a reader's key, so a wrong one just opens nothing.
    const opened = await Promise.allSettled(open.map(async ({ company, messages, key }) => el("article", {},
      el("p", { text: (await openWith(messages[0].letter, key)).text }), el("p", { className: "stamp" }, "Sent from inside", el("br"), company))));
    $("net-reports").replaceChildren(...opened.flatMap(({ value }) => value ?? []));
  } catch {
    $("net-status").textContent = "The test network can’t be reached right now. Try again later.";
  }
  $("net-address").hidden = false;
  $("net-address").replaceChildren("Contract ", el("code", { text: run.address }));
}
if (run) showNetwork(); else $("testnet").hidden = true;

practice = await world;
showMail();
await render();
$("send").disabled = false;
