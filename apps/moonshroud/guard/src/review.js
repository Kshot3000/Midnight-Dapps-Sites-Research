import { $, ask, el } from "./dom.mjs";
import { decodeTransaction } from "./lib/decode.mjs";
import { assess, withTransaction } from "./lib/rules.mjs";
import { loadLedger } from "./ledger.mjs";

// Approve stays off for a moment after each new request appears, so a click
// meant for the page or for the previous request cannot approve this one.
const SETTLE_MS = 900;
let current = null;
let review = null;
let ready = false;
let busy = false;
let timer = 0;
let closing = false;

const SCALE = {
  info: [0, "No warnings found"],
  caution: [1, "Check the details"],
  danger: [2, "Warning"],
  critical: [3, "Stop and read this"],
};
const LABELS = { info: "Note", caution: "Check", danger: "Warning", critical: "Stop" };

function fill(list, items) {
  list.replaceChildren(...items.map((text) => el("li", { text })));
}

function updateButtons() {
  const needsCheck = review && (review.level === "danger" || review.level === "critical");
  $("understand-row").hidden = !needsCheck;
  $("approve").disabled = busy || !ready || !review || (needsCheck && !$("understand").checked);
  $("reject").disabled = busy;
  $("block").disabled = busy;
}

function render(opening) {
  document.body.dataset.level = review.level;
  $("host").textContent = review.host;
  const net = review.network;
  $("meta").replaceChildren(...[review.official ? `Official ${review.official} site` : null, `Wallet: ${current.walletName}`, net.real ? `${net.label}, real money` : net.label].filter(Boolean).map((text) => el("span", { text })));
  const [lit, word] = opening ? [0, "Checking"] : SCALE[review.level];
  $("scale").replaceChildren(...[1, 2, 3].map((n) => el("i", { className: n <= lit ? "on" : "" })), el("span", { text: word }));
  $("title").textContent = review.title;
  // The headline figure sits in the sky, with a coin when it is NIGHT.
  const amount = review.facts.find((f) => f.strong);
  $("amount").hidden = !amount;
  $("amount").replaceChildren(...(amount ? [el("dt", { text: amount.label }), el("dd", { className: amount.value.length > 18 ? "long" : "" },
    / NIGHT$/.test(amount.value) ? el("img", { className: "coin", src: "art/coin.svg", alt: "" }) : null, el("span", { text: amount.value }))] : []));
  $("summary").textContent = opening ? "Opening the transaction to see what it does…" : review.summary;
  $("findings").replaceChildren(...review.findings.map((f) => el("li", { "data-level": f.level }, el("strong", { text: LABELS[f.level] }), el("span", { text: f.text }))));
  $("findings").hidden = !review.findings.length;
  $("facts").replaceChildren(...review.facts.filter((f) => f !== amount).map((f) => el("div", {}, el("dt", { text: f.label }), el("dd", { text: f.value, className: [f.mono && "mono", f.strong && "strong", f.block && "block"].filter(Boolean).join(" ") }))));
  $("facts").hidden = !$("facts").childElementCount;
  fill($("gets"), review.gets);
  fill($("keeps"), review.keeps);
  $("keeps-block").hidden = !review.keeps.length;
  $("raw").textContent = review.raw.length > 20_000 ? `${review.raw.slice(0, 20_000)}\n… ${review.raw.length - 20_000} more characters` : review.raw;
  $("approve").textContent = review.approve;
  $("remember-row").hidden = !review.canRemember;
  updateButtons();
}

async function load() {
  if (closing) return;
  const next = await ask({ kind: "next-review" });
  if (!next?.request) { closing = true; window.close(); return; }
  $("count").textContent = next.waiting > 1 ? `${next.waiting - 1} more waiting` : "";
  if (current?.id === next.request.id) return;
  current = next.request;
  const { id } = current;
  ready = false;
  busy = false;
  clearTimeout(timer);
  $("understand").checked = false;
  $("remember").checked = false;
  review = assess(current, next.context);
  $("loading").hidden = true;
  $("review").hidden = false;
  $("decide").hidden = false;
  render(Boolean(review.transaction));
  $("main").scrollTop = 0;
  $("reject").focus();
  document.title = `${review.title}: ${review.host}`;
  if (review.transaction) {
    let opened;
    try {
      const ledger = await loadLedger();
      opened = decodeTransaction(ledger, review.transaction, current.network);
    } catch { opened = { ok: false, reason: "Moonshroud could not start its transaction reader." }; }
    if (current.id !== id) return;
    review = withTransaction(review, opened, next.context);
    render(false);
  }
  timer = setTimeout(() => { ready = true; updateButtons(); }, SETTLE_MS);
}

async function answer(approved) {
  if (busy || !current || (approved && $("approve").disabled)) return;
  busy = true;
  updateButtons();
  await ask({ kind: "answer", id: current.id, approved, remember: review.canRemember && $("remember").checked, summary: review.summary, level: review.level, contracts: review.contracts });
  await load();
}

$("understand").addEventListener("change", updateButtons);
$("approve").addEventListener("click", (event) => { if (event.isTrusted) answer(true); });
$("reject").addEventListener("click", () => answer(false));
$("block").addEventListener("click", async () => {
  busy = true;
  updateButtons();
  await ask({ kind: "site", origin: current.origin, change: "blocked" });
  await load();
});
chrome.storage.session.onChanged.addListener((changes) => { if (changes.waiting && !busy) load(); });
// Notices when the page behind the request is closed or reloaded.
setInterval(() => { if (!busy) load(); }, 4000);
load();
