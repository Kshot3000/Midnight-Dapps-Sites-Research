import { $, el, hostOf } from "./dom.mjs";
import { inspectSite } from "./lib/site.mjs";
import { accessList, siteActions } from "./sites.mjs";

async function render() {
  const { agreed } = await chrome.storage.local.get("agreed");
  if (!agreed) {
    document.body.dataset.mode = "inactive";
    $("actions").replaceChildren(el("button", { type: "button", className: "button strong", text: "Finish setup", on: { click: () => { chrome.tabs.create({ url: "dashboard.html#welcome" }); window.close(); } } }));
    $("host").textContent = "Not set up yet";
    $("state").textContent = "Wallet requests are refused until you finish the setup.";
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  // The page guard answers only where it is running. That is also the test
  // for whether this tab is protected.
  let origin = null;
  try { origin = await chrome.tabs.sendMessage(tab.id, { kind: "where" }, { frameId: 0 }); } catch { /* not running here */ }
  if (!origin) {
    document.body.dataset.mode = "inactive";
    $("actions").hidden = true;
    $("host").textContent = "Not active on this tab";
    $("state").textContent = "If this is a normal website, reload it to turn protection on. Browser pages and app stores cannot be protected.";
    return;
  }
  const { sites = {} } = await chrome.storage.local.get("sites");
  const { tabs = {} } = await chrome.storage.session.get("tabs");
  const site = Object.hasOwn(sites, origin) ? sites[origin] : null;
  const seen = tabs[tab.id]?.origin === origin ? tabs[tab.id] : null;
  document.body.dataset.mode = seen?.unguarded ? "unguarded" : site?.mode ?? "guard";
  $("host").textContent = hostOf(origin);
  const wallets = seen?.wallets?.length ? `Watching requests to ${seen.wallets.join(", ")}.` : "No Midnight wallet has appeared on this page.";
  $("state").textContent = seen?.unguarded ? "Moonshroud could not protect this page. Do not use your wallet here."
    : site?.mode === "blocked" ? "Blocked. This site cannot reach your wallet."
      : site?.mode === "off" ? "Protection is off here. Requests go straight to your wallet."
        : wallets;
  const findings = inspectSite(origin).findings;
  $("findings").hidden = !findings.length;
  $("findings").replaceChildren(...findings.map((f) => el("li", { "data-level": f.level }, el("span", { text: f.text }))));
  $("access").hidden = !site || !Object.keys(site.wallets).length;
  $("access").replaceChildren(...(site ? accessList(origin, site, render) : []));
  $("actions").replaceChildren(...siteActions(origin, site, render));
}
$("open").addEventListener("click", () => { chrome.runtime.openOptionsPage(); window.close(); });
render();
