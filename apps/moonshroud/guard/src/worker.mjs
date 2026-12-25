// The decision point. Pages reach it only through the content scripts, and
// Chrome itself states which site each message came from, so a page cannot
// claim to be another site. Requests wait until the person answers; closing
// the review window counts as a rejection.
import { assess, canRemember, carriesTransaction, PASS_THROUGH, READ_METHODS } from "./lib/rules.mjs";
import { decodeArgs } from "./lib/codec.mjs";
import { applyAnswer, contractsOf, decide, DEFAULT_SETTINGS, disconnect, logActivity, MAX_WAITING_PER_SITE, newSite, rememberContracts } from "./lib/state.mjs";

const HOME = chrome.runtime.getURL("");
const isRead = (method) => READ_METHODS.includes(method);
const LINK_MINUTES = 30;
const BALANCE_MINUTES = 60;

// One change at a time, so two requests can never overwrite each other.
let queue = Promise.resolve();
const locked = (task) => {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
};
const local = async (key, fallback) => (await chrome.storage.local.get(key))[key] ?? fallback;
const session = async (key, fallback) => (await chrome.storage.session.get(key))[key] ?? fallback;
const saveLocal = (key, value) => chrome.storage.local.set({ [key]: value });
const saveSession = (key, value) => chrome.storage.session.set({ [key]: value });
const settings = async () => ({ ...DEFAULT_SETTINGS, ...(await local("settings", {})) });

const fingerprint = async (text) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

function originOf(sender) {
  if (sender.origin) return sender.origin;
  try { return new URL(sender.url).origin; } catch { return "null"; }
}

// Nothing is checked or kept until the person has read what Moonshroud handles
// and agreed to it. Requests are refused until then, never let through.
const agreed = async () => Boolean(await local("agreed", 0));
async function openSetup() {
  const tabs = await chrome.runtime.getContexts({ contextTypes: ["TAB"] });
  if (!tabs.some((t) => t.documentUrl?.startsWith(`${HOME}dashboard.html`))) await chrome.tabs.create({ url: "dashboard.html#welcome" });
}

async function record(entry) {
  if (!(await agreed())) return;
  if (!(await settings()).keepActivity) return;
  const activity = await local("activity", []);
  logActivity(activity, { at: Date.now(), ...entry });
  await saveLocal("activity", activity);
}

async function badge(waiting) {
  await chrome.action.setBadgeBackgroundColor({ color: "#c2410c" });
  await chrome.action.setBadgeText({ text: waiting.length ? String(waiting.length) : "" });
}

async function openReview() {
  const id = await session("reviewWindow", null);
  if (id !== null) {
    try { await chrome.windows.update(id, { focused: true, drawAttention: true }); return; } catch { /* closed: open a new one */ }
  }
  const created = await chrome.windows.create({ url: "review.html", type: "popup", width: 460, height: 760, focused: true });
  await saveSession("reviewWindow", created.id);
}

async function answerPage(item, verdict) {
  try {
    return await chrome.tabs.sendMessage(item.tabId, { kind: "verdict", verdict: { id: item.id, ...verdict } }, { documentId: item.documentId });
  } catch { return false; }
}

async function onRequest(message, sender) {
  if (!(await agreed())) {
    await openSetup();
    return { allow: false, code: "Rejected", reason: "Moonshroud is not set up yet. Finish the setup in its tab, then try again." };
  }
  const origin = originOf(sender);
  const request = {
    id: String(message.id), method: String(message.method), args: String(message.args), wallet: String(message.wallet),
    walletName: String(message.walletName), network: String(message.network), top: message.top, origin,
    tabId: sender.tab.id, documentId: sender.documentId, at: Date.now(),
  };
  const sites = await local("sites", {});
  const site = Object.hasOwn(sites, origin) ? sites[origin] : null;
  const decision = decide(site, request, { passThrough: PASS_THROUGH, isRead });
  const log = { origin, method: request.method, wallet: request.walletName, network: request.network };

  if (decision.action !== "ask") {
    if (decision.action === "allow" && request.method === "connect" && site.mode !== "off") {
      applyAnswer(site, request, true, false);
      site.lastSeen = Date.now();
      await saveLocal("sites", sites);
    }
    await record({ ...log, title: assess(request).title, decision: decision.action === "allow" ? "auto-allowed" : "auto-refused", quiet: true });
    return decision.action === "allow" ? { allow: true } : { allow: false, code: decision.code, reason: decision.reason };
  }

  // Sending the exact transaction the person just approved needs no second
  // question. Each approval covers one send.
  if (request.method === "submitTransaction") {
    const approved = await session("approvedTx", {});
    const key = await fingerprint(JSON.parse(request.args)[0] ?? "");
    const match = approved[key];
    if (match && match.origin === origin && match.network === request.network && Date.now() - match.at < LINK_MINUTES * 60_000) {
      delete approved[key];
      await saveSession("approvedTx", approved);
      await record({ ...log, title: "Sent a transaction you approved", summary: match.summary, decision: "auto-allowed" });
      return { allow: true };
    }
  }

  const waiting = await session("waiting", []);
  if (waiting.filter((w) => w.origin === origin).length >= MAX_WAITING_PER_SITE) {
    return { allow: false, code: "Rejected", reason: "Too many requests are waiting. Answer them in Moonshroud first." };
  }
  waiting.push(request);
  await saveSession("waiting", waiting);
  await badge(waiting);
  await openReview();
  return { pending: true };
}

async function onAnswer({ id, approved, remember, summary, level, contracts }) {
  const waiting = await session("waiting", []);
  const item = waiting.find((w) => w.id === id);
  if (!item) return { ok: false };
  const rest = waiting.filter((w) => w !== item);
  await saveSession("waiting", rest);
  await badge(rest);

  const sites = await local("sites", {});
  const firstVisit = !Object.hasOwn(sites, item.origin);
  const site = firstVisit ? newSite(Date.now()) : sites[item.origin];
  const { known } = await reviewContext(item);
  const review = assess(item, { known });
  if (approved || remember || !firstVisit) {
    applyAnswer(site, item, approved, remember && canRemember(item.method));
    if (approved && Array.isArray(contracts) && contracts.length && (await settings()).keepRecipients) rememberContracts(site, item.network, contracts);
    site.lastSeen = Date.now();
    sites[item.origin] = site;
    await saveLocal("sites", sites);
  }
  const delivered = await answerPage(item, approved ? { allow: true } : { allow: false, code: "Rejected", reason: "You rejected this in Moonshroud." });
  const text = typeof summary === "string" ? summary : review.summary;
  await record({ origin: item.origin, method: item.method, wallet: item.walletName, network: item.network, title: review.title, summary: text, level: level ?? review.level, decision: approved ? "approved" : "rejected", id: item.id });

  if (approved && delivered) {
    if (item.method === "makeTransfer" && (await settings()).keepRecipients) {
      const recipients = await local("recipients", []);
      for (const address of review.recipients) if (!recipients.some((r) => r.address === address)) recipients.push({ address, at: Date.now(), origin: item.origin });
      await saveLocal("recipients", recipients);
    }
    // Remember which result to expect, so its later send can be recognised.
    if (item.method === "makeTransfer" || item.method === "makeIntent" || (carriesTransaction(item.method) && item.method !== "submitTransaction")) {
      const running = await session("running", {});
      running[item.id] = { origin: item.origin, network: item.network, summary: text, documentId: item.documentId };
      await saveSession("running", running);
    }
  }
  return { ok: true, delivered: Boolean(delivered), left: rest.length };
}

const balanceKey = (origin, wallet, network) => JSON.stringify([origin, wallet, network]);

// Kept in memory only, and gone when the browser closes.
async function keepBalances(message, sender) {
  const amounts = {};
  let count = 0;
  for (const [type, value] of Object.entries(decodeArgs(message.balances) ?? {})) {
    if (typeof value === "bigint" && value >= 0n && (count += 1) <= 200) amounts[type] = `${value}`;
  }
  const balances = await session("balances", {});
  const now = Date.now();
  for (const key of Object.keys(balances)) if (now - balances[key].at > BALANCE_MINUTES * 60_000) delete balances[key];
  const key = balanceKey(originOf(sender), String(message.wallet), String(message.network));
  balances[key] = { ...balances[key], at: now, [message.method === "getShieldedBalances" ? "shielded" : "unshielded"]: amounts };
  await saveSession("balances", balances);
}

async function onReport(message, sender) {
  if (message.ok && typeof message.balances === "string") await keepBalances(message, sender);
  const running = await session("running", {});
  const job = running[message.id];
  if (job && job.documentId === sender.documentId) {
    delete running[message.id];
    await saveSession("running", running);
    if (message.ok && typeof message.tx === "string") {
      const approved = await session("approvedTx", {});
      const now = Date.now();
      for (const key of Object.keys(approved)) if (now - approved[key].at > LINK_MINUTES * 60_000) delete approved[key];
      approved[await fingerprint(message.tx)] = { origin: job.origin, network: job.network, summary: job.summary, at: now };
      await saveSession("approvedTx", approved);
    }
  }
  if (!message.ok) {
    const activity = await local("activity", []);
    const entry = activity.find((a) => a.id === message.id);
    if (entry) { entry.outcome = "Your wallet did not complete it."; await saveLocal("activity", activity); }
  }
}

// The page posted a message straight to a wallet's extension. It was stopped.
async function onBypass(message, sender) {
  const walletName = String(message.walletName);
  await record({ origin: originOf(sender), method: "bypass", wallet: walletName, network: "", title: "Tried to go around Moonshroud", summary: `This site sent a message straight to ${walletName}. Moonshroud stopped it.`, level: "danger", decision: "auto-refused", quiet: true });
}

async function reviewContext(item) {
  const recipients = await local("recipients", []);
  const sites = await local("sites", {});
  const seen = (await session("balances", {}))[balanceKey(item.origin, item.wallet, item.network)];
  return {
    known: recipients.map((r) => r.address), firstVisit: !Object.hasOwn(sites, item.origin),
    contracts: contractsOf(Object.hasOwn(sites, item.origin) ? sites[item.origin] : null, item.network),
    balances: seen && Date.now() - seen.at <= BALANCE_MINUTES * 60_000 ? seen : undefined,
  };
}

// The oldest request whose page is still open and still waiting for it.
async function nextReview() {
  let waiting = await session("waiting", []);
  const dropped = [];
  let current = null;
  for (const item of waiting) {
    let alive = false;
    try { alive = await chrome.tabs.sendMessage(item.tabId, { kind: "still-waiting", id: item.id }, { documentId: item.documentId }); } catch { /* page is gone */ }
    if (alive) { current = item; break; }
    dropped.push(item.id);
  }
  if (dropped.length) {
    waiting = waiting.filter((w) => !dropped.includes(w.id));
    await saveSession("waiting", waiting);
    await badge(waiting);
  }
  // The window closes itself on this answer. Letting go of it here, before any
  // other request is handled, makes the next one open its own window instead
  // of being rejected along with the closing one.
  if (!current) await saveSession("reviewWindow", null);
  return current ? { request: current, context: await reviewContext(current), waiting: waiting.length } : { request: null, waiting: 0 };
}

async function rejectAll(filter = () => true) {
  for (const item of (await session("waiting", [])).filter(filter)) await onAnswer({ id: item.id, approved: false, remember: false });
}

async function onSite({ origin, change }) {
  const sites = await local("sites", {});
  const site = Object.hasOwn(sites, origin) ? sites[origin] : newSite(Date.now());
  if (change === "forget") delete sites[origin];
  else {
    if (change === "disconnect" || change === "blocked") disconnect(site);
    if (change === "blocked" || change === "guard" || change === "off") site.mode = change;
    if (change?.read && site.wallets[change.wallet]) {
      if (change.value === "ask") delete site.wallets[change.wallet].reads[change.read];
      else site.wallets[change.wallet].reads[change.read] = change.value;
    }
    sites[origin] = site;
  }
  await saveLocal("sites", sites);
  if (change === "blocked") await rejectAll((w) => w.origin === origin);
  return { ok: true };
}

const fromPage = { request: onRequest, report: onReport, bypass: onBypass };
const fromUs = {
  agree: async () => { await saveLocal("agreed", Date.now()); return { ok: true }; },
  "next-review": nextReview,
  answer: onAnswer,
  site: onSite,
  "clear-data": async () => { await rejectAll(); const since = await local("agreed", 0); await chrome.storage.local.clear(); if (since) await saveLocal("agreed", since); await chrome.storage.session.remove("balances"); return { ok: true }; },
};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || typeof message?.kind !== "string") return false;
  const ours = sender.origin === HOME.slice(0, -1) && sender.url?.startsWith(HOME);
  if (ours && Object.hasOwn(fromUs, message.kind)) {
    locked(() => fromUs[message.kind](message)).then(respond, () => respond({ ok: false }));
    return true;
  }
  if (ours || !sender.tab) return false;
  if (message.kind === "wallets" || message.kind === "unguarded") {
    locked(async () => {
      if (!(await agreed())) return;
      const tabs = await session("tabs", {});
      tabs[sender.tab.id] = { ...(tabs[sender.tab.id]?.documentId === sender.documentId ? tabs[sender.tab.id] : {}), documentId: sender.documentId, origin: originOf(sender), ...(message.kind === "wallets" ? { wallets: message.names.slice(0, 10).map(String) } : { unguarded: true }) };
      if (!sender.frameId) await saveSession("tabs", tabs);
    }).then(() => respond(true), () => respond(false));
    return true;
  }
  if (Object.hasOwn(fromPage, message.kind)) {
    // An error here must refuse the request, never let it through.
    locked(() => fromPage[message.kind](message, sender)).then(respond, () => respond({ allow: false, code: "InternalError", reason: "Moonshroud could not check this request, so it was stopped." }));
    return true;
  }
  return false;
});

chrome.windows.onRemoved.addListener((id) => locked(async () => {
  if ((await session("reviewWindow", null)) !== id) return;
  await saveSession("reviewWindow", null);
  await rejectAll();
}));

chrome.tabs.onRemoved.addListener((id) => locked(async () => {
  const tabs = await session("tabs", {});
  delete tabs[id];
  await saveSession("tabs", tabs);
}));

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install" || reason === "update") agreed().then((yes) => { if (!yes) openSetup(); });
});
