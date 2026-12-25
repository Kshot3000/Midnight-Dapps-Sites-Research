import { $, ago, ask, el, hostOf } from "./dom.mjs";
import { inspectSite } from "./lib/site.mjs";
import { networkInfo, shortAddress, shorten } from "./lib/format.mjs";
import { DEFAULT_SETTINGS } from "./lib/state.mjs";
import { accessList, siteActions } from "./sites.mjs";

const VIEWS = ["welcome", "sites", "activity", "settings", "about"];
const DECISIONS = { approved: "You approved", rejected: "You rejected", "auto-allowed": "Allowed", "auto-refused": "Refused" };

let ready = true;

function showView() {
  // Until the person agrees, nothing works, so every link leads to the setup.
  if (!ready) history.replaceState(null, "", "#welcome");
  const wanted = location.hash.slice(1);
  const view = VIEWS.includes(wanted) ? wanted : "sites";
  for (const name of VIEWS) $(`view-${name}`).hidden = name !== view;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${view}`) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

async function render() {
  const { sites = {}, activity = [], recipients = [], settings = {}, agreed } = await chrome.storage.local.get(null);
  if (ready !== Boolean(agreed)) {
    ready = Boolean(agreed);
    showView();
  }
  $("setup").hidden = ready;
  $("on").hidden = !ready;
  const entries = Object.entries(sites).sort((a, b) => b[1].lastSeen - a[1].lastSeen);
  $("no-sites").hidden = entries.length > 0;
  const times = (list) => list.reduce((n, a) => n + (a.count ?? 1), 0);
  const tally = [
    ["Connected now", entries.filter(([, s]) => Object.values(s.wallets).some((w) => w.active)).length],
    ["Requests checked", times(activity)],
    ["Stopped", times(activity.filter((a) => a.decision === "rejected" || a.decision === "auto-refused"))],
  ];
  $("tally").hidden = !entries.length;
  $("tally").replaceChildren(...tally.map(([label, value]) => el("div", {}, el("dt", { text: label }), el("dd", { text: String(value) }))));
  $("site-list").replaceChildren(...entries.map(([origin, site]) => {
    const serious = inspectSite(origin).findings.filter((f) => f.level !== "info");
    const mode = { blocked: "Blocked", off: "Protection off" }[site.mode];
    return el("article", { className: "card", "data-origin": origin },
      el("h2", { text: hostOf(origin) }),
      el("p", { className: "quiet", text: [mode, `last used ${ago(site.lastSeen)}`].filter(Boolean).join(", ") }),
      serious.length ? el("ul", { className: "findings" }, ...serious.map((f) => el("li", { "data-level": f.level }, el("span", { text: f.text })))) : null,
      ...accessList(origin, site, render),
      ...Object.entries(site.contracts ?? {}).filter(([, used]) => used.length).map(([network, used]) => el("p", { className: "quiet", text: `Contracts you approved on ${networkInfo(network).label}: ${used.slice(-3).reverse().map((a) => shorten(a, 8, 6)).join(", ")}${used.length > 3 ? ` and ${used.length - 3} more` : ""}` })),
      el("div", { className: "stack" }, ...siteActions(origin, site, render), el("button", { type: "button", className: "link", text: "Forget this site", on: { click: async () => { await ask({ kind: "site", origin, change: "forget" }); render(); } } })));
  }));

  $("no-activity").hidden = activity.length > 0;
  $("export").hidden = !activity.length;
  $("activity-list").replaceChildren(...activity.map((a) => el("li", { "data-decision": a.decision },
    el("p", { className: "verdict", text: DECISIONS[a.decision] ?? a.decision }),
    el("div", {},
      el("h3", { text: a.count > 1 ? `${a.title}, ${a.count} times` : a.title }),
      a.summary ? el("p", { text: a.summary }) : null,
      a.outcome ? el("p", { text: a.outcome }) : null,
      el("p", { className: "quiet mono", text: [hostOf(a.origin), a.network].filter(Boolean).join(" · ") })),
    el("p", { className: "quiet", text: ago(a.at) }))));

  for (const key of Object.keys(DEFAULT_SETTINGS)) $(key).checked = settings[key] ?? DEFAULT_SETTINGS[key];
  $("no-recipients").hidden = recipients.length > 0;
  $("recipients").replaceChildren(...recipients.map((r) => el("li", {}, el("span", { className: "mono", text: shortAddress(r.address), title: r.address }), el("span", { className: "quiet", text: hostOf(r.origin) }))));
}

for (const key of Object.keys(DEFAULT_SETTINGS)) {
  $(key).addEventListener("change", async () => {
    const { settings = {} } = await chrome.storage.local.get("settings");
    await chrome.storage.local.set({ settings: { ...settings, [key]: $(key).checked } });
    $("settings-status").textContent = "Saved.";
  });
}
$("agree").addEventListener("click", async () => { await ask({ kind: "agree" }); await render(); $("on").focus(); });
$("export").addEventListener("click", async () => {
  const { activity = [] } = await chrome.storage.local.get("activity");
  const url = URL.createObjectURL(new Blob([JSON.stringify(activity.map(({ at, ...rest }) => ({ time: new Date(at).toISOString(), ...rest })), null, 2)], { type: "application/json" }));
  el("a", { href: url, download: "moonshroud-activity.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});
const confirming = (on) => { $("erase").hidden = on; $("erase-confirm").hidden = !on; if (on) $("erase-no").focus(); };
$("erase").addEventListener("click", () => confirming(true));
$("erase-no").addEventListener("click", () => confirming(false));
$("erase-yes").addEventListener("click", async () => { await ask({ kind: "clear-data" }); confirming(false); $("settings-status").textContent = "Erased."; });
chrome.storage.local.onChanged.addListener(render);
window.addEventListener("hashchange", showView);
showView();
render();
