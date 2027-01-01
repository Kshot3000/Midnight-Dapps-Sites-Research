import { BuildError, readBuild } from "../../upgrade-check/src/build.mjs";
import { ChainError, INDEXERS, fetchState } from "../../upgrade-check/src/chain.mjs";
import { KeyholdersError } from "./hex.mjs";
import { drawMoon } from "./moon.mjs";
import { sampleFiles } from "./sample.mjs";
import { connectWallet, findWallets, sendWithWallet } from "./wallet.mjs";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const plural = (count, one) => `${count} ${one}${count === 1 ? "" : "s"}`;

// Midnight's ledger library is large, so it loads with the first real action.
let library;
const load = () => (library ??= Promise.all([import("./contract.mjs"), import("./keys.mjs"), import("./proposal.mjs"), import("./review.mjs"), import("./practice.mjs")])
  .then((parts) => Object.assign({}, ...parts)).catch((error) => { library = null; throw error; }));

let source = null; // { network, address, indexer } or { practice, people }
let contract = null;
let proposal = null;
let ownBuild = null;
let newKeys = {};
let committee = [];
let key = null;

// Running things

function showError(error) {
  const expected = [KeyholdersError, BuildError, ChainError].some((kind) => error instanceof kind);
  // Wallets report refusals as plain objects with a reason.
  const wallet = error?.type === "DAppConnectorAPIError" ? `Your wallet did not go ahead: ${String(error.reason ?? error.code).slice(0, 200)}` : null;
  if (wallet) console.warn(error);
  else if (!expected) console.error(error);
  $("error").textContent = expected ? error.message : wallet ?? "Something went wrong. The browser console has the details.";
  $("toast").hidden = false;
}
$("dismiss").addEventListener("click", () => { $("toast").hidden = true; });

let busy = null;
/** A second press is dropped, so nothing is signed or sent twice. Chosen files wait their turn instead. */
async function run(work, { wait = false } = {}) {
  while (wait && busy) await busy;
  if (busy) return;
  let finished;
  busy = new Promise((resolve) => { finished = resolve; });
  document.body.setAttribute("aria-busy", "true");
  $("toast").hidden = true;
  try { await work(await load()); } catch (error) { showError(error); } finally {
    busy = null;
    finished();
    document.body.removeAttribute("aria-busy");
  }
}
const on = (id, type, work) => $(id).addEventListener(type, (event) => { event.preventDefault(); run((lib) => work(lib, event)); });

/** Hands over the chosen files and clears the input, so the same file can be chosen again. */
function onFiles(input, work) {
  input.addEventListener("change", () => {
    const files = [...input.files];
    input.value = "";
    if (files.length) run((lib) => work(lib, files), { wait: true });
  });
}
const fromFolder = (files) => files.map((file) => ({ path: file.webkitRelativePath || file.name, size: file.size, bytes: async () => new Uint8Array(await file.arrayBuffer()) }));

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  make("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const reveal = (id) => {
  $(id).focus({ preventScroll: true });
  $(id).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
};

// The contract

const SEND_NOTE = "Any wallet can send it and pays the fee in test DUST. It does not need to belong to a keyholder.";
const networkName = { preview: "Preview testnet", preprod: "Preprod testnet", undeployed: "Private network" };

function syncNetwork() { $("indexer-field").hidden = Object.hasOwn(INDEXERS, $("network").value); }
$("network").addEventListener("change", syncNetwork);
syncNetwork();

async function readChain(lib, from = source) {
  if (from.practice) return lib.readContract(from.practice.state());
  return lib.readContract((await fetchState({ url: from.indexer, address: from.address })).bytes);
}

function takeContract(lib, next) {
  contract = next;
  committee = [...contract.committee];
  newKeys = {};
  $("needed").value = Math.min(contract.threshold, Math.max(1, committee.length));
}

const contractMoon = drawMoon($("contract-moon"));

/** With a proposal open, the seats sit beside it and hold the buttons to sign. */
async function showContract(lib, seats = null, { done = false } = {}) {
  const { describeControl, shortKey, sameKey } = lib;
  $("start").hidden = true;
  $("key").hidden = Boolean(source.practice);
  $("where").textContent = source.practice ? "Practice contract, in this browser only" : `${networkName[source.network]} · ${source.address}`;
  $("control").textContent = done ? "The contract has changed" : describeControl(contract).replace(/\.$/, "");
  const holders = seats ?? contract.committee.map((member) => ({ key: member, signed: false, you: Boolean(key && sameKey(member, key.publicKey)) }));
  $("seats").replaceChildren(...holders.map(({ key: member, signed, you, sign }, index) => {
    const seat = make("li", { className: signed ? "signed" : "", title: `${member.tag} ${member.value}` },
      make("i", { ariaHidden: "true" }),
      make("div", {}, make("strong", { textContent: you ? "You" : `Keyholder ${index + 1}` }), make("span", { textContent: signed ? "Signed" : proposal ? "Not signed yet" : shortKey(member) })));
    if (sign && !signed) seat.append(sign(index));
    return seat;
  }));
  $(proposal ? "sheet-seats" : "holders").append($("seats"));
  $("holders").hidden = Boolean(proposal) || !holders.length;
  contractMoon({ parts: holders.length, lit: holders.map(({ signed }) => signed || done), need: contract.threshold, full: done });
  $("contract-note").textContent = `${plural(Object.keys(contract.circuits).length, "circuit")}. ${contract.counter ? `Changed ${plural(contract.counter, "time")} since it was deployed.` : "Not changed since it was deployed."}`;
  $("contract").hidden = false;
}

on("leave", "click", () => {
  source = contract = proposal = ownBuild = null;
  for (const id of ["contract", "holders", "propose", "proposal"]) $(id).hidden = true;
  $("start").hidden = false;
  $("key").hidden = false;
  scrollTo(0, 0);
});

function showProposing(lib) {
  const locked = contract.threshold > contract.committee.length;
  $("propose").hidden = Boolean(proposal) || locked;
  $("sample-build").hidden = !source.practice;
  $("new-build").classList.remove("ready");
  $("new-build").querySelector(".drop-name").textContent = "Choose the compiled folder";
  $("new-build").querySelector(".drop-detail").textContent = "What compact compile wrote, with keys inside";
  const names = Object.entries(contract.circuits).filter(([, { hash }]) => hash).map(([name]) => name);
  $("switch-off").replaceChildren(...names.map((name) => make("label", {}, make("input", { type: "checkbox", value: name }), name)));
  showCommittee(lib);
}

function showCommittee({ shortKey, sameKey }) {
  $("committee").replaceChildren(...committee.map((member) => {
    const label = `${shortKey(member)}${key && sameKey(member, key.publicKey) ? " (you)" : ""}`;
    const remove = make("button", { type: "button", className: "link", textContent: "Remove", ariaLabel: `Remove ${label}` });
    remove.addEventListener("click", () => run((lib) => { committee = committee.filter((other) => other !== member); showCommittee(lib); }));
    return make("li", {}, make("span", { className: "mono", textContent: label, title: member.value }), remove);
  }));
  $("needed-of").textContent = `of ${committee.length}`;
}

async function openContract(lib, next, text = null) {
  const parsed = text === null ? null : lib.parseProposal(text);
  const found = await readChain(lib, next);
  source = next;
  proposal = parsed;
  ownBuild = null;
  takeContract(lib, found);
  showProposing(lib);
  if (proposal) await showProposal(lib);
  else {
    $("proposal").hidden = true;
    await showContract(lib);
  }
  reveal(proposal ? "proposal" : "contract");
}

const indexerFor = (network) => {
  const url = INDEXERS[network] ?? $("indexer").value.trim();
  if (!url) {
    $("network").value = network;
    syncNetwork();
    throw new KeyholdersError(`Give an indexer address for the ${networkName[network] ?? "network"} first.`);
  }
  return url;
};

on("lookup", "submit", (lib) => {
  const network = $("network").value;
  return openContract(lib, { network, address: $("address").value.trim().replace(/^0x/i, "").toLowerCase(), indexer: indexerFor(network) });
});

onFiles($("open-proposal"), async (lib, [file]) => {
  const text = await file.text();
  const { network, address } = lib.parseProposal(text);
  if (network === lib.PRACTICE) throw new KeyholdersError("That proposal is from practice mode. It belongs to a contract that no longer exists.");
  if (!Object.hasOwn(networkName, network)) throw new KeyholdersError("Keyholders works on test networks only.");
  await openContract(lib, { network, address, indexer: indexerFor(network) }, text);
});

on("practice", "click", async (lib) => {
  const people = [lib.createKey(), lib.createKey(), lib.createKey()];
  const keys = await verifierKeys(sampleFiles("old"));
  const practice = await lib.PracticeChain.create({ keys, committee: people.map(({ publicKey }) => publicKey), threshold: 2 });
  await openContract(lib, { practice, people, network: lib.PRACTICE, address: practice.address });
});

// Making a proposal

async function verifierKeys(files) {
  const keys = {};
  for (const file of files) {
    const name = file.path.match(/(?:^|\/)keys\/([^/]+)\.verifier$/)?.[1];
    if (name) keys[name] = await file.bytes();
  }
  if (!Object.keys(keys).length) throw new KeyholdersError("That build has no verifier keys. Compile it without --skip-zk.");
  return keys;
}

async function takeNewBuild(files) {
  const build = await readBuild(files);
  if (build.problems.length) throw new KeyholdersError(build.problems[0]);
  newKeys = await verifierKeys(files);
  $("new-build").classList.add("ready");
  $("new-build").querySelector(".drop-name").textContent = files[0].path.split("/")[0];
  $("new-build").querySelector(".drop-detail").textContent = `Toolchain ${build.compiler}, ${plural(Object.keys(newKeys).length, "circuit")}`;
}
onFiles($("new-build").querySelector("input"), (lib, files) => takeNewBuild(fromFolder(files)));
on("sample-build", "click", () => takeNewBuild(sampleFiles("new")));

on("add-holder", "click", (lib) => {
  const added = lib.parsePublicKey($("holder").value);
  if (committee.some((member) => lib.sameKey(member, added))) throw new KeyholdersError("That key is already on the list.");
  committee = [...committee, added];
  $("holder").value = "";
  showCommittee(lib);
});

on("make", "click", async (lib) => {
  const threshold = Number($("needed").value);
  if (!Number.isInteger(threshold) || threshold < 1) throw new KeyholdersError("Say how many signatures are needed, 1 or more.");
  const next = await lib.createProposal({
    network: source.network, address: source.address, contract, keys: newKeys,
    remove: [...$("switch-off").querySelectorAll("input:checked")].map(({ value }) => value),
    authority: { committee, threshold },
  });
  proposal = next;
  ownBuild = null;
  $("propose").hidden = true;
  await showProposal(lib);
  reveal("proposal");
});

// Reading, signing and sending it

const fillAlert = (id, texts) => {
  $(id).hidden = !texts.length;
  $(id).querySelector("ul").replaceChildren(...texts.map((textContent) => make("li", { textContent })));
};

async function showProposal(lib) {
  const review = await lib.reviewProposal({ proposal, contract, build: ownBuild, you: key?.publicKey });
  const mine = (holder) => (source.practice ? source.people.find(({ publicKey }) => lib.sameKey(publicKey, holder.key)) : holder.you ? key : null);
  const signButton = (person) => (index) => {
    const button = make("button", { type: "button", className: "primary", textContent: source.practice ? "Sign" : "Sign with my key" });
    if (source.practice) button.ariaLabel = `Sign as keyholder ${index + 1}`;
    button.addEventListener("click", () => run(async () => {
      if (!$("agree").checked) throw new KeyholdersError("Read the change, then tick the box to say you want it.");
      proposal = lib.signProposal(proposal, contract, person);
      await showProposal(lib);
    }));
    return button;
  };
  await showContract(lib, review.holders.map((holder) => ({ ...holder, sign: !review.problems.length && mine(holder) ? signButton(mine(holder)) : null })));
  $("changes").replaceChildren(...review.changes.map(({ kind, title, lines, match }) => make("li", { className: kind },
    make("h3", { textContent: title }),
    ...lines.map((textContent) => make("p", { textContent, className: /build/.test(textContent) ? (match === "yes" ? "yes" : "no") : "" })))));
  fillAlert("problems", review.problems);
  fillAlert("warnings", review.warnings);
  $("own-build").hidden = !proposal.changes.some(({ type }) => type === "insert");
  $("sample-own").hidden = !source.practice;
  $("code").textContent = await lib.proposalCode(proposal);

  const missing = Math.max(0, review.need - review.have);
  $("tally").textContent = `${review.have} of ${plural(review.need, "signature")}`;
  $("agree").checked = false;
  const canSign = !review.problems.length && review.holders.some((holder) => !holder.signed && mine(holder));
  $("proposal").querySelector(".agree").hidden = !canSign;
  $("sign-note").textContent = source.practice ? "You play all three here. In real use, each keyholder signs on their own computer."
    : !key ? "Open your key below to sign." : review.holders.some(({ you }) => you) ? "" : "Your key is not one of this contract’s keyholders.";
  $("sign-note").hidden = !$("sign-note").textContent;
  $("pass-on").hidden = Boolean(source.practice);

  $("send").disabled = !review.ready;
  $("send").textContent = review.problems.length ? "Cannot be sent" : missing ? `${plural(missing, "more signature")} needed` : source.practice ? "Make the change" : "Send with my wallet";
  $("send-note").textContent = source.practice ? "Midnight’s own ledger code checks the signatures and applies the change here in your browser."
    : SEND_NOTE;
  $("wallets").replaceChildren();
  $("proposal").hidden = false;
}

onFiles($("own-build").querySelector("input"), async (lib, files) => { ownBuild = await readBuild(fromFolder(files)); await showProposal(lib); });
on("sample-own", "click", async (lib) => { ownBuild = await readBuild(sampleFiles("new")); await showProposal(lib); });
on("save", "click", (lib) => download(`proposal-${proposal.address.slice(0, 8)}-${proposal.counter + 1}.json`, lib.formatProposal(proposal)));
onFiles($("add-copy"), async (lib, files) => {
  const copies = await Promise.all(files.map(async (file) => lib.parseProposal(await file.text())));
  proposal = lib.mergeProposals(proposal, ...copies);
  await showProposal(lib);
});
on("discard", "click", async (lib) => {
  proposal = null;
  ownBuild = null;
  $("proposal").hidden = true;
  takeContract(lib, contract);
  showProposing(lib);
  await showContract(lib);
  reveal("contract");
});

async function finish(lib) {
  proposal = null;
  ownBuild = null;
  $("proposal").hidden = true;
  showProposing(lib);
  await showContract(lib, null, { done: true });
  $("contract-note").textContent += " Your change is in.";
  reveal("contract");
}

async function sendThrough(lib, wallet) {
  let before;
  const onAsk = () => { $("send-note").textContent = "Check your wallet to approve. Unlock it first if it’s locked."; };
  const onWait = () => { $("send-note").textContent = "Your wallet is still finishing its last transaction. Asking again in a minute, and it will want your approval again."; };
  onAsk();
  try {
    const api = await connectWallet(wallet, proposal.network);
    // Look again: someone may have changed the contract while this was being signed.
    before = await readChain(lib);
    await sendWithWallet(api, await lib.buildTransaction(proposal, before, proposal.network), { onAsk, onWait });
  } catch (error) {
    $("send-note").textContent = SEND_NOTE;
    throw error;
  }
  $("send-note").textContent = "Sent. Waiting for the chain to include it.";
  for (let tries = 0; tries < 60; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const now = await readChain(lib).catch(() => null);
    if (now && now.counter > before.counter) {
      takeContract(lib, now);
      return finish(lib);
    }
  }
  throw new KeyholdersError("The change has not shown up after two minutes. Look the contract up again later before sending it a second time.");
}

on("send", "click", async (lib) => {
  if (source.practice) {
    source.practice.apply(await lib.buildTransaction(proposal, contract, lib.PRACTICE));
    takeContract(lib, await readChain(lib));
    return finish(lib);
  }
  const wallets = findWallets();
  if (!wallets.length) throw new KeyholdersError("No Midnight wallet found in this browser. Install one such as Lace or 1AM, or send the file to someone who has one.");
  if (wallets.length === 1) return sendThrough(lib, wallets[0]);
  $("wallets").replaceChildren(...wallets.map((wallet) => {
    const button = make("button", { type: "button", className: "button", textContent: wallet.name });
    button.addEventListener("click", () => run((ready) => sendThrough(ready, wallet)));
    return button;
  }));
});

// The holder's own key

const keyAction = () => $("key-form").elements["key-action"].value;
function syncKeyForm() {
  const action = keyAction();
  for (const field of document.querySelectorAll("[data-key]")) field.hidden = !field.dataset.key.split(" ").includes(action);
  $("key-go").textContent = { open: "Open", create: "Make and save", import: "Save it locked" }[action];
}
for (const choice of $("key-form").elements["key-action"]) choice.addEventListener("change", syncKeyForm);
syncKeyForm();

async function showKey(lib) {
  $("key-closed").hidden = Boolean(key);
  $("key-open").hidden = !key;
  $("public-key").textContent = key ? `${key.publicKey.tag}:${key.publicKey.value}` : "";
  if (!contract) return;
  showCommittee(lib);
  await (proposal ? showProposal(lib) : showContract(lib));
}

on("key-form", "submit", async (lib) => {
  const action = keyAction();
  const passphrase = $("passphrase").value;
  if (action === "open") {
    const [file] = $("key-file").files;
    if (!file) throw new KeyholdersError("Choose your key file first.");
    key = await lib.unlockKey(await file.text(), passphrase);
  } else {
    const next = action === "create" ? lib.createKey() : lib.importKey($("secret").value);
    if (passphrase !== $("repeat").value) throw new KeyholdersError("The passphrases differ.");
    download(`keyholder-${next.publicKey.value.slice(0, 8)}.json`, await lib.lockKey(next, passphrase));
    key = next;
  }
  $("key-form").reset();
  syncKeyForm();
  await showKey(lib);
});
on("forget", "click", (lib) => { key = null; return showKey(lib); });

// An unsaved signature should not vanish with a stray click.
window.addEventListener("beforeunload", (event) => { if (proposal?.signatures.length && !source.practice) event.preventDefault(); });

for (const button of document.querySelectorAll("[data-copy]")) {
  const label = button.textContent;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent);
      button.textContent = "Copied";
      $("copied").textContent = "Copied";
    } catch {
      getSelection().selectAllChildren($(button.dataset.copy));
      button.textContent = "Selected, press copy";
    }
    setTimeout(() => { button.textContent = label; $("copied").textContent = ""; }, 2000);
  });
}

// The pictures on the first screen: two of three people sign, and the moon clears.

for (const node of document.querySelectorAll(".phases .moon")) {
  const have = Number(node.dataset.have);
  drawMoon(node)({ parts: 3, lit: [have > 0, false, have > 1], need: 2 });
}
$("practice-too").addEventListener("click", () => $("practice").click());

// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./vault.mjs").then(({ openScene }) => openScene($("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}
const heroMoon = drawMoon($("hero-moon"));
const heroSteps = [[false, false, false], [true, false, false], [true, false, true]];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
heroMoon({ parts: 3, lit: heroSteps[still ? 2 : 0], need: 2 });
if (!still) for (const step of [1, 2]) setTimeout(() => heroMoon({ parts: 3, lit: heroSteps[step], need: 2 }), step * 900);
