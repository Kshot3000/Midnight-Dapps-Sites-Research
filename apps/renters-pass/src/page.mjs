import run from "../live/last-run-preview.json";
import { house, people as folk, room } from "./folk.mjs";

const $ = (id) => document.getElementById(id);
const dollars = (value) => `$${Number(value).toLocaleString("en-US")}`;
const plate = (id) => id.toString(16).padStart(64, "0").slice(0, 4).toUpperCase();
const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

// The contract's code is large, so it loads after the page is on screen.
const loading = Promise.all([import("./practice.mjs"), import("./contract.mjs"), import("./homes.mjs"), import("./records.mjs"), import("./words.mjs"), import("./chain.mjs"), import("./keep.mjs"), import("./reasons.mjs")])
  .then((modules) => Object.assign({}, ...modules));
let app;

// ---- Where it runs ----------------------------------------------------------------

// What is on screen: one home, and this visitor's own part in it.
// home: { id, landlord?, advert }. me: the renter's records, once they applied.
let mode = "practice", practice, home, me, wallet, prover, working = false;

const STORE = "renters-pass:v1";
// Private windows can refuse to keep anything. Then it lasts until the page closes.
let unkept;
const saved = () => { if (unkept) return unkept; try { return JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { return {}; } };
const saveAll = (all) => { try { localStorage.setItem(STORE, JSON.stringify(all)); unkept = undefined; } catch { unkept = all; } };
const save = (id, part) => {
  const all = { ...saved() };
  all[id] = { ...all[id], ...part };
  if (!all[id].landlord && !all[id].renter) delete all[id];
  saveAll(all);
};

/** Runs one circuit, in memory or on the test network, and shows how it is going. An error that says unsent never left the wallet. */
async function call(circuit, privateState, args, happened, say) {
  if (mode === "practice") { await practice.chain.call(circuit, privateState, ...args); return show(practice.chain.ledger()); }
  let submitting = false;
  try {
    if (!wallet) throw new Error("Connect your wallet first.");
    const [testnet, { openProver }] = await Promise.all([import("./testnet.mjs"), import("./prover.mjs")]);
    prover ??= openProver();
    say("Checking the rules…");
    await testnet.call({
      api: wallet, network: "preview", address: run.address, circuit, privateState, args, prover,
      onStep: (step) => {
        if (step === "submitting") submitting = true;
        else say({ proving: "Making the proof in your browser. This can take a minute.", waiting: "Your wallet is still finishing your last transaction. Keep this page open, and approve this one when it asks." }[step] ?? "Proof made. Approve it in your wallet.");
      },
    });
  } catch (error) {
    if (error.disconnected) await dropWallet();
    throw Object.assign(error, { unsent: !submitting });
  }
  say("Sent. Waiting for the network…");
  const ledger = await app.waitFor("preview", run.address, happened);
  show(ledger);
  showMine(ledger);
}

async function busy(status, text, work) {
  if (working) return;
  working = true;
  const say = (line, bad = false) => { status.textContent = line; status.classList.toggle("bad", bad); };
  document.body.classList.add("busy");
  $("homes").disabled = true;
  say(text);
  try { say((await work(say)) ?? ""); } catch (error) { say(error.refused ?? app.explain(error), true); } finally { working = false; $("homes").disabled = false; document.body.classList.remove("busy"); }
}

// ---- The renter --------------------------------------------------------------------

const steps = ["apply", "wait", "introduce", "done"];
// The house in the opening is an extra. The page works the same without it.
// A link to a home skips it and goes straight to that home.
if (location.hash.length > 1) document.documentElement.classList.remove("has-3d");
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./block.mjs").then(({ openBlock }) => openBlock($("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

const step = (name) => steps.forEach((each) => { $(`step-${each}`).hidden = each !== name; });
const yearsAgo = (years) => { const day = new Date(); day.setUTCFullYear(day.getUTCFullYear() - years); return day.toISOString().slice(0, 10); };
const JOBS = ["Harbor Clinic", "Night Owl Café"];

function readForm() {
  const pays = [$("pay"), $("pay-two")].map((input) => Number(input.value || 0));
  if (pays.some((pay) => !Number.isInteger(pay) || pay < 0 || pay > 999_999)) throw new Error("Type your pay in whole dollars.");
  const jobs = pays.map((monthly, i) => ({ employer: JOBS[i], monthly })).filter(({ monthly }) => monthly > 0);
  return { name: app.tidy($("name").value), jobs, lastFiled: $("eviction").value ? yearsAgo(Number($("eviction").value)) : undefined };
}

$("step-apply").addEventListener("submit", (event) => {
  event.preventDefault();
  busy($("status"), "Applying…", async (say) => {
    const form = readForm();
    const rent = Number(home.rules.rent);
    const together = mode === "practice" ? Number($("people").value) : 1;
    const shares = mode === "practice" ? app.splitRent(rent, together) : [Number($("share").value)];
    // A second try keeps the same pass: if the first one did get through, the contract won't count this person twice.
    const before = mode === "testnet" ? me : undefined;
    const keep = { ...form, share: shares[0], pass: before?.pass ?? app.randomBytes(), household: before?.household ?? app.randomBytes() };
    if (mode === "testnet") {
      if (!Number.isInteger(shares[0]) || shares[0] < 1) throw new Error("Type your share of the rent in whole dollars.");
      const code = $("code").value.trim();
      if (code && !/^[0-9a-f]{64}$/i.test(code)) throw new Error("That roommate’s code isn’t complete. It has 64 letters and numbers.");
      if (code) keep.household = fromHex(code);
    }
    const renter = app.makeRenter(keep);
    const marker = app.markerFor(keep.pass, home.id);
    // Kept before it is sent: if the network is slow to answer, the pass must not be lost.
    if (mode === "testnet") remember(keep);
    try {
      await call("apply", app.stateOf(renter), [home.id, BigInt(shares[0])], (ledger) => ledger.applications.member(marker), say);
    } catch (error) {
      const refused = /^failed assert/.test(error?.message);
      if (refused) error.refused = `Refused. ${app.explain(error)} Nothing was sent, so the landlord can’t tell that you tried.`;
      if (refused || error.unsent) {
        if (before) remember(before); else forget();
      }
      throw error;
    }
    remember(keep);
    // Practice roommates apply with the same household code. You never see their pay.
    if (together > 1) {
      me.friends = [["Sam Okafor", 3.4], ["Priya Nair", 4.1]].map(([name, times], i) => app.makeRenter({ name, jobs: [{ employer: `${name}’s job`, monthly: Math.ceil(shares[i + 1] * times) }], contact: `555-01${77 + i}`, household: keep.household }));
      for (const [i, friend] of me.friends.entries()) await call("apply", app.stateOf(friend), [home.id, BigInt(shares[i + 1])]);
    }
    await refresh();
    $("renter-title").scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
});

/** keep: what the form held, the pass and the household code. */
function remember(keep) {
  const { marker: _, ...kept } = keep;
  me = { ...kept, marker: app.markerFor(keep.pass, home.id) };
  if (mode === "testnet") save(home.key, { advert: home.advert, at: Date.now(), renter: { ...kept, pass: toHex(keep.pass), household: toHex(keep.household) } });
}

function forget() {
  me = undefined;
  if (mode === "testnet") save(home.key, { renter: undefined });
}

$("step-introduce").addEventListener("submit", (event) => {
  event.preventDefault();
  busy($("status"), "Locking your name for this landlord…", async (say) => {
    const contact = app.tidy($("contact").value);
    for (const friend of me.friends ?? []) if (!practice.chain.ledger().introductions.member(app.markerFor(friend.pass, home.id))) await call("introduce", app.stateOf(friend), [home.id]);
    await call("introduce", app.stateOf(app.makeRenter({ ...me, contact })), [home.id], (ledger) => ledger.introductions.member(me.marker), say);
  });
});

$("withdraw").addEventListener("click", () => busy($("status"), "Taking it back…", async (say) => {
  for (const friend of me.friends ?? []) await call("withdraw", { pass: friend.pass }, [home.id]);
  await call("withdraw", { pass: me.pass }, [home.id], (ledger) => !ledger.applications.member(me.marker), say);
  forget();
  await refresh();
  return "Your application is gone from the landlord’s list.";
}));

function showRenter(view) {
  const household = me && view.households.find(({ members }) => members.some(({ marker }) => marker === me.marker));
  if (!household) return step("apply");
  const mine = household.members.find(({ marker }) => marker === me.marker);
  $("my-plate").textContent = plate(household.id);
  $("roommate-code").hidden = mode === "practice" || household.whole;
  $("my-code").textContent = toHex(me.household);
  if (mine.introduction) {
    $("restart").hidden = mode === "testnet"; // A real application stays. Forgetting its pass would let the same person apply twice.
    const jobs = me.jobs.map(({ employer, monthly }) => `${dollars(monthly)} a month from ${employer}`);
    $("knows").replaceChildren(...["Your name and how to reach you", `That you cover ${dollars(me.share)} of the ${dollars(view.rent)} rent, three times over`, "That you have no eviction it counts"].map((text) => make("li", { textContent: text })));
    $("never").replaceChildren(...[...jobs, "Your birthday", ...(me.lastFiled ? [`The eviction filed in ${me.lastFiled.slice(0, 4)}`] : []), ...(me.friends ? ["What Sam and Priya earn. You didn’t either"] : [])].map((text) => make("li", { textContent: text })));
    return step("done");
  }
  step(household.invited ? "introduce" : "wait");
}

// ---- The landlord --------------------------------------------------------------------

const known = new Set(), opened = new Set();
function showLandlord(view) {
  $("building").dataset.home = mode === "practice" ? app.HOMES.findIndex(({ name }) => name === home.advert) : 1;
  $("sign").textContent = `${home.advert}, ${dollars(view.rent)}`;
  const spare = Math.max(0, 6 - view.households.length);
  $("windows").replaceChildren(...view.households.map((household) => {
    const { id, people, covered, whole, invited, members } = household;
    const own = members.some(({ marker }) => marker === me?.marker);
    const met = home.landlord ? members.filter(({ introduction }) => introduction).map((member) => app.readIntroduction(member, home.landlord)) : [];
    const glass = make("div", { className: "glass" }, room(),
      make("div", { className: "people", ariaHidden: "true" }, ...folk(people, id, met.length > 0)),
      make("div", { className: "blind", ariaHidden: "true" }));
    const item = make("li", { className: `flat${met.length ? " open" : ""}${met.length && !opened.has(id) ? " opening" : ""}${own ? " own" : ""}${known.has(id) ? "" : " new"}` }, glass);
    const sill = make("div", { className: "nameplate" },
      make("p", { className: "about" }, make("b", { className: "plate", textContent: plate(id) }), own ? " (you)" : ""),
      ...(met.length ? [make("ul", { className: "met" }, ...met.map(({ name, contact }) => make("li", {}, make("b", { textContent: name }), ` ${contact}`)))] : []),
      make("p", { className: "about", textContent: `${people === 1 ? "1 person" : `${people} people`}, ${whole ? "covers the rent" : `covers ${dollars(covered)}`}` }));
    item.append(sill);
    if (met.length) opened.add(id);
    known.add(id);
    if (home.landlord && whole && !invited) {
      const button = make("button", { type: "button", textContent: "Invite", ariaLabel: `Invite household ${plate(id)}` });
      button.addEventListener("click", () => invite(id, own));
      sill.append(button);
    } else if (invited && !met.length) sill.append(make("p", { className: "tag", textContent: "Invited" }));
    return item;
  }), ...Array.from({ length: spare }, () => make("li", { className: "flat empty", ariaHidden: "true" }, make("div", { className: "glass" }))));

  const own = me && view.households.find(({ members }) => members.some(({ marker }) => marker === me.marker));
  $("building").classList.toggle("moving-in", Boolean(own?.members.some(({ marker, introduction }) => introduction && marker === me.marker)));
  const facts = own ? [["Household", own.id.toString(16)], ["People", own.people], ["Rent covered", dollars(own.covered)], ["Invited", own.invited ? "Yes" : "No"],
    ...own.members.flatMap(({ marker, share, introduction }, i) => [[`Person ${i + 1}`, `${marker.toString(16)}, covers ${dollars(share)}`], ...(introduction ? [[`Introduction ${i + 1}, locked`, introduction.words.map((word) => word.toString(16)).join(" ")]] : [])])] : [["Your household", "Not on the record yet"]];
  $("raw").replaceChildren(...facts.map(([name, value]) => make("div", {}, make("dt", { textContent: name }), make("dd", { textContent: value }))));
}

const invite = (id, own) => busy($("landlord-status"), "Inviting…", async (say) => {
  await call("invite", { landlord: home.landlord }, [id], (ledger) => ledger.households.member(id) && ledger.households.lookup(id).invited, say);
  if (own) $("renter-title").scrollIntoView({ block: "nearest", behavior: "smooth" });
  else if (mode === "practice") return "Invited. They’re made up, so they won’t answer. Invite your own household too.";
});

$("post-home").addEventListener("submit", (event) => {
  event.preventDefault();
  busy($("post-status"), "Posting…", async (say) => {
    const advert = app.tidy($("advert").value), rent = Number($("rent").value);
    if (!advert) throw new Error("Describe the home in a few words.");
    const landlord = app.randomScalar(), now = Math.floor(Date.now() / 1000);
    const listing = app.makeListing({ advert, landlord: app.landlordKey(landlord), rent, companies: app.PRACTICE_COMPANIES.root, now, closes: now + 30 * 86_400 });
    const id = app.listingId(listing), key = id.toString(16);
    // Kept before it is sent: without this key nobody can invite, or read who got in touch.
    save(key, { advert, at: Date.now(), landlord: String(landlord) });
    try {
      await call("list", { landlord }, [listing], (ledger) => ledger.listings.member(id), say);
    } catch (error) {
      if (error.unsent || /^failed assert/.test(error?.message)) save(key, { landlord: undefined });
      throw error;
    } finally { showMine(); refresh().catch(() => {}); }
    history.replaceState(null, "", linkTo(key, advert));
    await openLink();
  });
});

// ---- One home on screen ------------------------------------------------------------------

function show(ledger) {
  const view = home && app.readHome(ledger, home.id);
  if (!view) return;
  home.rules = view;
  showRenter(view);
  showLandlord(view);
}
const refresh = async () => {
  const live = mode === "testnet";
  const ledger = live ? (await app.readContract("preview", run.address)).ledger : practice.chain.ledger();
  show(ledger);
  if (live) showMine(ledger);
};
const linkTo = (key, advert) => `#${new URLSearchParams({ home: key, advert })}`;

// ---- Every home this browser holds a key or a pass for -----------------------------------

const SETTLED = 60 * 60_000; // A transaction that hasn't landed by now never will: it expires after 30 minutes.
let lastLedger;

/** How one home stands. undefined: it never reached the network, so there is nothing to show. */
function standing(ledger, key, { landlord, renter, at = 0 }) {
  const id = BigInt(`0x${key}`), view = app.readHome(ledger, id);
  const waiting = Date.now() - at < SETTLED ? { text: "Not on the network yet. It can take a few minutes." } : undefined;
  if (!view) return waiting;
  const closed = Number(view.closes) * 1000 < Date.now() ? "Closed to new applications. " : "";
  const lines = [];
  if (landlord) {
    const ready = view.households.filter(({ whole, invited }) => whole && !invited).length;
    const met = view.households.flatMap(({ members }) => members).filter(({ introduction }) => introduction).length;
    lines.push(`You posted it. ${closed}${ready ? `${ready === 1 ? "1 household covers" : `${ready} households cover`} the rent, waiting for you to invite. ` : ""}${met ? `${met === 1 ? "1 person has" : `${met} people have`} introduced themselves.` : ready ? "" : "Nobody to invite yet."}`.trim());
  }
  if (renter) {
    const marker = app.markerFor(fromHex(renter.pass), id);
    const household = view.households.find(({ members }) => members.some((member) => member.marker === marker));
    const mine = household?.members.find((member) => member.marker === marker);
    if (mine) lines.push(mine.introduction ? "You introduced yourself." : household.invited ? "You’re invited. Say who you are." : "You applied. No invitation yet.");
    else if (waiting) lines.push("Your application isn’t on the network yet.");
  }
  return lines.length ? { text: lines.join(" "), open: true } : undefined;
}

function showMine(ledger = lastLedger) {
  lastLedger = ledger;
  const all = saved(), keys = Object.keys(all);
  $("mine").hidden = mode !== "testnet";
  $("mine-lost").hidden = !unkept || !keys.length;
  $("save-copy").hidden = !keys.length;
  const rows = keys.filter((key) => all[key].advert).sort((a, b) => (all[b].at ?? 0) - (all[a].at ?? 0)).flatMap((key) => {
    const { advert } = all[key], now = ledger ? standing(ledger, key, all[key]) : { text: "Checking the network…", open: true };
    if (!now) return [];
    const here = home?.key === key;
    const name = now.open && !here ? make("a", { href: linkTo(key, advert), textContent: advert }) : make("b", { textContent: advert });
    return [make("li", {}, name, here ? " (open below)" : "", make("span", { textContent: now.text }))];
  });
  $("mine-list").replaceChildren(...rows);
  $("mine-none").hidden = rows.length > 0;
}

const downloads = (name, contents) => {
  const href = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  make("a", { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
};

$("save-copy").addEventListener("submit", (event) => {
  event.preventDefault();
  busy($("copy-status"), "Locking your copy…", async () => {
    downloads(`renters-pass-${new Date().toISOString().slice(0, 10)}.json`, await app.lockCopy(saved(), $("save-password").value));
    $("save-password").value = "";
    return "Saved to your downloads. Nobody can reset the password, so keep it somewhere safe.";
  });
});

$("open-copy").addEventListener("submit", (event) => {
  event.preventDefault();
  busy($("copy-status"), "Opening your copy…", async () => {
    const [file] = $("copy-file").files;
    if (!file) throw new Error("Pick the file you saved.");
    const copy = await app.openCopy(await file.text(), $("open-password").value);
    const { ledger } = await app.readContract("preview", run.address);
    saveAll(app.mergeHomes(saved(), copy, (key, renter) => ledger.applications.member(app.markerFor(fromHex(renter.pass), BigInt(`0x${key}`)))));
    event.target.reset();
    if (home) await openLink();
    showMine(ledger);
    return "Your homes are back.";
  });
});

// Opens another home's link in this tab. Nothing may change under a transaction that is under way.
addEventListener("hashchange", () => {
  if (!app || !location.hash.includes("home=")) return;
  if (working) { history.replaceState(null, "", home?.key ? linkTo(home.key, home.advert) : location.pathname); return; }
  $("landlord-status").textContent = $("post-status").textContent = "";
  busy($("status"), "Opening the home…", async () => {
    if (mode === "testnet") await openLink();
    else { document.querySelector("[name=mode][value=testnet]").checked = true; await setMode("testnet"); }
    $("try").scrollIntoView({ block: "start", behavior: "smooth" });
  });
});

function explain({ rent, times, clearAfter }) {
  $("rules").textContent = `This home asks for ${dollars((Number(rent) * Number(times)) / 10)} a month (${Number(times) / 10} times the rent), records signed in the last 60 days, and no eviction since ${new Date(Number(clearAfter) * 86_400_000).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}.`;
}

async function pickHome(index) {
  const picked = await practice.home(index);
  home = { id: picked.id, landlord: picked.landlord, advert: app.HOMES[index].name, rules: picked.listing };
  me = undefined;
  known.clear(); opened.clear();
  explain(picked.listing);
  $("building").hidden = false;
  await refresh();
}

/** Opens the home named in the page's address, if there is one. */
async function openLink() {
  const link = new URLSearchParams(location.hash.slice(1));
  const key = link.get("home") ?? "", advert = link.get("advert") ?? "";
  home = me = undefined;
  known.clear(); opened.clear();
  const found = /^[0-9a-f]{1,64}$/.test(key);
  $("post-home").hidden = found;
  $("building").hidden = $("picked").hidden = $("share-link").hidden = !found;
  $("apply").disabled = !found;
  $("rules").textContent = found ? "" : "Post a home first, or open a link to one.";
  step("apply");
  showMine();
  if (!found) { if (Object.keys(saved()).length) refresh().catch(() => {}); return; }
  const { ledger } = await app.readContract("preview", run.address);
  const id = BigInt(`0x${key}`);
  const rules = app.readHome(ledger, id);
  $("apply").disabled = true;
  showMine(ledger);
  if (!rules) throw new Error("This home isn’t on the test network.");
  if (toHex(rules.home) !== toHex(app.advertId(advert))) throw new Error("This link’s description doesn’t match the home on the network. Ask the landlord for a new link.");
  // A list of one company would tell the landlord who signed for you.
  if (rules.companies !== app.PRACTICE_COMPANIES.root) throw new Error("This landlord uses a list of companies this page doesn’t know.");
  const { landlord, renter } = saved()[key] ?? {};
  home = { id, key, advert, rules, landlord: landlord && BigInt(landlord) };
  if (renter) me = { ...renter, pass: fromHex(renter.pass), household: fromHex(renter.household), marker: app.markerFor(fromHex(renter.pass), id) };
  $("apply").disabled = false;
  $("picked").textContent = `${advert}, ${dollars(rules.rent)} a month`;
  $("share").value = String(rules.rent);
  explain(rules);
  // A home first opened from its link is listed under this name from now on.
  if ((landlord || renter) && !saved()[key].advert) save(key, { advert });
  show(ledger);
  showMine(ledger);
}

async function setMode(next) {
  mode = next;
  const live = mode === "testnet";
  $("mode-note").textContent = live ? "Real transactions with test tokens. Use made-up names: the pass companies here are made up too." : "Everyone here is made up. Play both sides.";
  $("homes").hidden = $("living").hidden = live;
  $("share-field").hidden = $("code-field").hidden = $("wallets").hidden = !live;
  $("mine").hidden = !live;
  $("picked").hidden = $("post-home").hidden = $("share-link").hidden = true;
  $("status").textContent = $("landlord-status").textContent = "";
  document.body.classList.toggle("live", live);
  if (live) { listWallets(); await openLink(); } else { $("apply").disabled = false; await pickHome(Number(document.querySelector("[name=home]:checked").value)); }
}

// ---- Wallets --------------------------------------------------------------------------------

/** The wallet hung up, so offer to connect again instead of asking it forever. */
function dropWallet() {
  wallet = undefined;
  $("post").disabled = true;
  return listWallets();
}

async function listWallets() {
  const { findWallets, connectWallet } = await import("./wallet.mjs");
  if (wallet) return;
  const found = findWallets();
  $("wallets").replaceChildren(...(found.length ? found.map((each) => {
    const button = make("button", { type: "button", className: "plain", textContent: `Connect ${each.name}` });
    button.addEventListener("click", async () => {
      button.disabled = true;
      $("wallets").querySelector(".bad")?.remove();
      try {
        wallet = await connectWallet(each);
        $("wallets").replaceChildren(make("p", { textContent: `${each.name} connected on Preview.` }));
        $("post").disabled = false;
      } catch (error) { button.disabled = false; $("wallets").append(make("p", { className: "bad", textContent: app.explain(error) })); }
    });
    return button;
  }) : [make("p", { textContent: "No Midnight wallet found. Add 1AM or Lace to this browser, switch it to Preview and reload. 1AM pays the test fees for you. Lace needs free test tokens first." })]));
}

// ---- The test network ----------------------------------------------------------------------------

async function showNetwork() {
  $("net-note").hidden = false;
  $("net-note").textContent = `Contract ${run.address}. Nobody can change its rules, not even the person who made it.`;
  try {
    const { ledger } = await app.readContract("preview", run.address);
    const count = (map) => Number(map.size());
    $("net-status").textContent = `${count(ledger.listings)} practice homes posted, ${count(ledger.applications)} people proved they qualify, and ${count(ledger.introductions)} introduced themselves. Not one payslip is on the record.`;
  } catch { $("net-status").textContent = "The test network can’t be reached right now. Try again later."; }
}

// ---- Start -----------------------------------------------------------------------------------------

const copy = async (button, text) => {
  const before = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; $("copied").textContent = "Copied"; setTimeout(() => { button.textContent = before; }, 1600); } catch { button.textContent = "Select and copy"; }
};
$("copy-code").addEventListener("click", () => copy($("copy-code"), $("my-code").textContent));
$("copy-link").addEventListener("click", () => copy($("copy-link"), location.href));
$("to-landlord").addEventListener("click", () => $("landlord-title").scrollIntoView({ block: "start", behavior: "smooth" }));
$("another").addEventListener("click", () => { history.replaceState(null, "", location.pathname); openLink(); });
$("restart").addEventListener("click", () => {
  me = undefined;
  busy($("status"), "", async () => { practice = await app.openPractice(); await pickHome(Number(document.querySelector("[name=home]:checked").value)); });
});
for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", () => copy(button, $(button.dataset.copy).textContent));
for (const radio of document.querySelectorAll("[name=mode]")) radio.addEventListener("change", () => setMode(radio.value).catch((error) => { $("status").textContent = app.explain(error); $("status").classList.add("bad"); }));

const HOMES = [["Studio on Alder Street", 1250], ["One-bedroom on Quay Road", 1850], ["Three-bedroom on Mill Lane", 3300]];
$("homes").append(...HOMES.map(([name, rent], index) => {
  const radio = make("input", { type: "radio", name: "home", value: String(index), checked: index === 1 });
  radio.addEventListener("change", () => busy($("status"), "", () => pickHome(index)));
  return make("label", { className: `home-${index}` }, radio, house(index), make("span", {}, make("b", { textContent: name }), ` ${dollars(rent)}`));
}));

try {
  app = await loading;
  practice = await app.openPractice();
  const linked = location.hash.includes("home=");
  if (linked) document.querySelector("[name=mode][value=testnet]").checked = true;
  await setMode(linked ? "testnet" : "practice");
} catch (error) {
  $("status").textContent = app ? app.explain(error) : "This browser could not run the contract. Try a current Chrome, Firefox or Safari.";
  $("status").classList.add("bad");
}
if (app) showNetwork();
// Wallets can add themselves a moment after the page loads, and other people act while it is open.
setTimeout(() => { if (mode === "testnet") listWallets(); }, 800);
setInterval(() => { if (mode === "testnet" && (home || Object.keys(saved()).length) && !working && !document.hidden) refresh().catch(() => {}); }, 15_000);
