import { $, ago, ask, el, hostOf } from "./dom.mjs";
import { inspectSite } from "./lib/site.mjs";
import { shortAddress } from "./lib/format.mjs";
import { DEFAULT_SETTINGS } from "./lib/state.mjs";
import { accessList, siteActions } from "./sites.mjs";

const VIEWS = ["welcome", "sites", "activity", "settings", "about"];
const DECISIONS = { approved: "You approved", rejected: "You rejected", "auto-allowed": "Allowed", "auto-refused": "Refused" };

function showView() {
  const wanted = location.hash.slice(1);
  const view = VIEWS.includes(wanted) ? wanted : "sites";
  for (const name of VIEWS) $(`view-${name}`).hidden = name !== view;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${view}`) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

async function render() {
  const { sites = {}, activity = [], recipients = [], settings = {} } = await chrome.storage.local.get(null);
  const entries = Object.entries(sites).sort((a, b) => b[1].lastSeen - a[1].lastSeen);
  $("no-sites").hidden = entries.length > 0;
  $("sites").replaceChildren(...entries.map(([origin, site]) => {
    const serious = inspectSite(origin).findings.filter((f) => f.level !== "info");
    const mode = { blocked: "Blocked", off: "Protection off" }[site.mode];
    return el("article", { className: "card", "data-origin": origin },
      el("h2", { text: hostOf(origin) }),
      el("p", { className: "quiet", text: [mode, `last used ${ago(site.lastSeen)}`].filter(Boolean).join(", ") }),
      serious.length ? el("ul", { className: "findings" }, ...serious.map((f) => el("li", { "data-level": f.level }, el("span", { text: f.text })))) : null,
      ...accessList(origin, site, render),
      el("div", { className: "stack" }, ...siteActions(origin, site, render), el("button", { type: "button", className: "link", text: "Forget this site", on: { click: async () => { await ask({ kind: "site", origin, change: "forget" }); render(); } } })));
  }));

  $("no-activity").hidden = activity.length > 0;
  $("export").hidden = !activity.length;
  $("activity").replaceChildren(...activity.map((a) => el("li", { "data-decision": a.decision },
    el("p", { className: "activity-head" }, el("strong", { text: a.title }), el("span", { text: `${DECISIONS[a.decision] ?? a.decision}${a.count > 1 ? `, ${a.count} times` : ""}` })),
    a.summary ? el("p", { text: a.summary }) : null,
    a.outcome ? el("p", { text: a.outcome }) : null,
    el("p", { className: "quiet", text: [hostOf(a.origin), a.network, ago(a.at)].filter(Boolean).join(" · ") }))));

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
