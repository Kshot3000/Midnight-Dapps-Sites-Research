// Pure rules for stored state: site permissions and the activity list.
export const ACTIVITY_LIMIT = 500;
export const MAX_WAITING_PER_SITE = 5;
export const DEFAULT_SETTINGS = { keepActivity: true, keepRecipients: true };

export const CONTRACT_LIMIT = 100;
export const newSite = (now) => ({ mode: "guard", firstSeen: now, lastSeen: now, wallets: {}, contracts: {} });
export const newWallet = (name) => ({ name, active: false, always: false, networks: [], reads: {}, proofs: false });

// Decides without asking when the person has already answered, or when the
// request reveals nothing. Everything else is "ask".
export function decide(site, request, { passThrough, isRead }) {
  if (site?.mode === "blocked") return { action: "deny", code: "PermissionRejected", reason: "You blocked this site in Moonshroud." };
  if (site?.mode === "off") return { action: "allow", why: "off" };
  const wallet = site?.wallets[request.wallet];
  if (request.method === "connect") {
    return wallet?.always && wallet.networks.includes(request.network) ? { action: "allow", why: "remembered" } : { action: "ask" };
  }
  if (!wallet?.active) return { action: "deny", code: "Disconnected", reason: "This site is no longer connected. Connect again to continue." };
  if (passThrough.has(request.method)) return { action: "allow", why: "harmless" };
  if (isRead(request.method) && wallet.reads[request.method] === "allow") return { action: "allow", why: "remembered" };
  if (isRead(request.method) && wallet.reads[request.method] === "deny") return { action: "deny", code: "PermissionRejected", reason: "You chose to keep this private from this site." };
  if (request.method === "getProvingProvider" && wallet.proofs) return { action: "allow", why: "remembered" };
  return { action: "ask" };
}

export function applyAnswer(site, request, approved, remember) {
  const wallet = site.wallets[request.wallet] ??= newWallet(request.walletName);
  if (request.method === "connect") {
    if (!approved) return;
    wallet.name = request.walletName;
    wallet.active = true;
    if (!wallet.networks.includes(request.network)) wallet.networks.push(request.network);
    if (remember) wallet.always = true;
  } else if (remember && request.method === "getProvingProvider") wallet.proofs = approved;
  else if (remember) wallet.reads[request.method] = approved ? "allow" : "deny";
}

// Contracts the person has approved on this site, newest last. A site that
// suddenly calls another one may have been tampered with.
export function rememberContracts(site, network, addresses) {
  const all = site.contracts ??= {};
  const before = Object.hasOwn(all, network) ? all[network] : [];
  const used = [...new Set(addresses)].filter((a) => /^[0-9a-f]{64}$/.test(a));
  all[network] = [...before.filter((a) => !used.includes(a)), ...used].slice(-CONTRACT_LIMIT);
}
export const contractsOf = (site, network) => (site?.contracts && Object.hasOwn(site.contracts, network) ? site.contracts[network] : []);

export function disconnect(site) {
  for (const wallet of Object.values(site.wallets)) Object.assign(wallet, { active: false, always: false, networks: [], reads: {}, proofs: false });
}

// Sites poll balances every few seconds; repeats are counted, not listed.
export function logActivity(activity, entry) {
  const same = activity.slice(0, 25).findIndex((a) => a.quiet && entry.quiet && a.origin === entry.origin && a.method === entry.method && a.decision === entry.decision);
  if (same >= 0) {
    const [found] = activity.splice(same, 1);
    activity.unshift({ ...found, at: entry.at, count: (found.count ?? 1) + 1 });
  } else activity.unshift(entry);
  activity.length = Math.min(activity.length, ACTIVITY_LIMIT);
}
