// The permission controls shared by the toolbar popup and the dashboard.
import { ask, el } from "./dom.mjs";
import { readTitle } from "./lib/rules.mjs";

export function accessList(origin, site, changed) {
  const wallets = Object.entries(site.wallets).filter(([, w]) => w.active || Object.keys(w.reads).length);
  return wallets.map(([key, wallet]) => {
    const reads = Object.entries(wallet.reads);
    return el("section", { className: "access" },
      el("h3", { text: wallet.name }),
      el("p", { className: "quiet", text: [wallet.active ? `Connected on ${wallet.networks.join(", ")}` : "Not connected", wallet.always ? "reconnects without asking" : null, wallet.proofs ? "can create proofs without asking" : null].filter(Boolean).join(", ") }),
      reads.length ? el("ul", { className: "rows" }, ...reads.map(([method, value]) => el("li", {},
        el("span", { text: readTitle(method).replace(/^See your/, "Your") }),
        el("select", { "aria-label": `${readTitle(method)} on ${origin}`, on: { change: async (event) => { await ask({ kind: "site", origin, change: { wallet: key, read: method, value: event.target.value } }); changed(); } } },
          ...[["allow", "Allowed"], ["deny", "Refused"], ["ask", "Ask me"]].map(([v, text]) => el("option", { value: v, text, selected: v === value })))))) : null);
  });
}

export function siteActions(origin, site, changed) {
  const act = (text, change, className = "button") => el("button", { type: "button", className, text, on: { click: async () => { await ask({ kind: "site", origin, change }); changed(); } } });
  if (site?.mode === "blocked") return [act("Unblock this site", "guard")];
  if (site?.mode === "off") return [act("Turn protection back on", "guard", "button strong"), act("Block this site", "blocked")];
  const connected = site && Object.values(site.wallets).some((w) => w.active);
  return [connected ? act("Disconnect this site", "disconnect", "button strong") : null, act("Block this site", "blocked"), act("Turn off protection here", "off", "link")].filter(Boolean);
}
