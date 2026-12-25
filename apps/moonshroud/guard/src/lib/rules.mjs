// Turns one wallet request into what the person needs to know: what happens,
// what the site gets, what stays private, and what looks wrong.
//
// Levels: info < caution < danger < critical. No level means "safe". The
// absence of a warning only means none of these checks found a problem.
import { Callback, decodeArgs, fromBase64, fromHex, showArgs } from "./codec.mjs";
import { findLookalike, parseAddress } from "./address.mjs";
import { inspectSite } from "./site.mjs";
import { isNight, networkInfo, shortAddress, shorten, toAmount, tokenAmount } from "./format.mjs";

export const LEVELS = ["info", "caution", "danger", "critical"];
export const worst = (findings, floor = "info") => LEVELS[Math.max(LEVELS.indexOf(floor), ...findings.map((f) => LEVELS.indexOf(f.level)))];
const note = (level, code, text) => ({ level, code, text });

// Asked for constantly by normal sites and reveal nothing about the person.
export const PASS_THROUGH = new Set(["hintUsage", "getConnectionStatus", "getConfiguration"]);

const READS = {
  getShieldedAddresses: { title: "See your private address", gets: ["Your shielded address and its public keys"], keeps: ["What that address holds and its history"], why: "A site that has this address can recognise you when you return." },
  getUnshieldedAddress: { title: "See your public address", gets: ["Your public address, and through it every public payment you have made"], keeps: ["Your shielded address and balances"], why: "This address is public. Every site you give it to can link you to your public history." },
  getDustAddress: { title: "See your DUST address", gets: ["Your DUST address"], keeps: ["Your other addresses and balances"], why: "A site that has this address can recognise you when you return." },
  getShieldedBalances: { title: "See your private balances", gets: ["How much you hold of every shielded token"], keeps: ["Where those tokens came from"], why: "These amounts are hidden on the network. Approving shows them to this site." },
  getUnshieldedBalances: { title: "See your public balances", gets: ["How much you hold of NIGHT and other public tokens"], keeps: ["Your shielded balances"], why: "Knowing what you hold helps scammers choose who to target." },
  getDustBalance: { title: "See your DUST balance", gets: ["Your DUST balance and its limit, which shows roughly how much NIGHT you hold"], keeps: ["Your addresses and other balances"], why: "The limit is tied to your NIGHT balance, so it gives that away." },
  getTxHistory: { title: "See your transaction history", gets: ["The transactions linked to your wallet, private ones included"], keeps: ["The private details inside those transactions"], why: "This list can tie your private activity together. Few sites need it." },
};
export const READ_METHODS = Object.keys(READS);
export const readTitle = (method) => READS[method]?.title ?? method;

const KNOWN = new Set(["connect", ...PASS_THROUGH, ...READ_METHODS, "getProvingProvider", "makeTransfer", "makeIntent", "signData", "balanceUnsealedTransaction", "balanceSealedTransaction", "submitTransaction"]);
export const canRemember = (method) => method === "connect" || method === "getProvingProvider" || Object.hasOwn(READS, method);
export const carriesTransaction = (method) => method === "submitTransaction" || method === "balanceSealedTransaction" || method === "balanceUnsealedTransaction";

const HIDDEN_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\u{e0000}-\u{e007f}]/u;
export const revealHidden = (text) => text.replace(new RegExp(HIDDEN_CHARS, "gu"), (c) => `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`);

// The site picks this name, so it is shown as a quote and cut short. Names
// that no Compact contract could have may be written to mislead.
const plainName = (name) => /^[A-Za-z_$][\w$]{0,63}$/.test(name);
const actionName = (name) => (plainName(name) ? name : `“${shorten(revealHidden(name), 40, 10)}”`);

function checkRecipient(address, kind, network, known) {
  const parsed = parseAddress(address);
  if (!parsed.ok) return [note("critical", "bad-address", `${parsed.reason} Money sent there could be lost.`)];
  const out = [];
  if (parsed.network !== network) out.push(note("critical", "wrong-network", `The recipient’s address is for ${networkInfo(parsed.network).label}, but this request is on ${networkInfo(network).label}.`));
  if (kind && parsed.kind !== kind) out.push(note("critical", "wrong-kind", `This sends ${kind} tokens to a ${parsed.kind} address.`));
  const twin = findLookalike(address, known);
  if (twin) out.push(note("critical", "lookalike", `This address starts and ends like one you have paid before (${shortAddress(twin)}), but it is a different address. Scammers make copies like this.`));
  else if (!known.some((k) => k.toLowerCase() === address.toLowerCase())) out.push(note("caution", "new-recipient", "You have not paid this address through Moonshroud before. Check it with the person or service you mean to pay."));
  return out;
}

const list = (value) => (Array.isArray(value) ? value : value && typeof value === "object" && !(value instanceof Callback) ? [value] : []);
const tokenType = (entry) => entry?.type ?? entry?.tokenType;

function totals(entries) {
  return entries.map((entry) => tokenAmount(entry?.value, tokenType(entry), entry?.kind)).join(" + ");
}

// Compares what leaves with the balance the wallet last reported to this site.
// The page could have altered that report, so it only ever adds a warning.
function checkShare(entries, balances, plain) {
  const spent = new Map();
  for (const entry of entries) {
    const amount = toAmount(entry?.value);
    const key = `${entry?.kind}:${tokenType(entry)}`;
    if (amount !== null && amount > 0n) spent.set(key, (spent.get(key) ?? 0n) + amount);
  }
  const out = [];
  for (const [key, amount] of spent) {
    const [kind, type] = key.split(":");
    const held = balances?.[kind] && Object.hasOwn(balances[kind], type) ? BigInt(balances[kind][type]) : 0n;
    if (held <= 0n) continue;
    const name = isNight(type, kind) ? "public NIGHT" : `${kind === "shielded" ? "private" : "public"} token ${shorten(type)}`;
    if (amount > held) out.push(note("caution", "over-balance", `This is more ${name} than your wallet last reported.`));
    else if (amount * 10n >= held * 9n) out.push(note(isNight(type, kind) && !plain ? "danger" : "caution", "nearly-all", `This takes ${amount === held ? "all" : "nearly all"} of your ${name}, going by the balance your wallet last reported.`));
  }
  return out;
}

const HANDLERS = {
  connect({ host, network }) {
    const net = networkInfo(network);
    return {
      title: "Connect to your wallet",
      summary: `${host} wants to connect to your wallet on ${net.label}.`,
      gets: ["That you have a wallet, and which network it uses", "The ability to send further requests, each checked by Moonshroud"],
      keeps: ["Your addresses, balances and history, until you allow them", "Your recovery phrase and keys. No site ever needs these"],
      findings: net.real === null ? [note("caution", "network", "Moonshroud does not recognise the network this site asked for.")] : [],
      approve: "Connect",
    };
  },

  makeTransfer({ args, network, known, balances }) {
    const outputs = list(args[0]);
    const findings = [];
    if (!outputs.length) findings.push(note("critical", "empty", "The request does not say who would be paid or how much."));
    const facts = [];
    for (const out of outputs) {
      const amount = toAmount(out?.value);
      const isPrivate = out?.kind === "shielded";
      facts.push({ label: outputs.length > 1 ? `Payment ${facts.length / 3 + 1}` : "You send", value: tokenAmount(out?.value, tokenType(out), out?.kind), strong: true });
      facts.push({ label: "To", value: String(out?.recipient ?? "Not given"), mono: true });
      facts.push({ label: "Visible to", value: isPrivate ? "Only you and the recipient" : "Everyone. Amount and addresses are public" });
      if (amount === null || amount <= 0n) findings.push(note("critical", "bad-amount", "The amount is missing or not valid."));
      if (out?.kind !== "shielded" && out?.kind !== "unshielded") findings.push(note("danger", "kind", "The request does not say whether this payment is private or public."));
      findings.push(...checkRecipient(out?.recipient, out?.kind, network, known));
      if (!isNight(tokenType(out), out?.kind)) findings.push(note("caution", "token", "Moonshroud cannot name this token, so the amount is shown in its smallest units."));
    }
    if (outputs.length > 1) findings.push(note("caution", "many", `This one approval makes ${outputs.length} separate payments.`));
    findings.push(...checkShare(outputs, balances, true));
    return {
      title: "Send money",
      summary: outputs.length ? `Send ${totals(outputs)}${outputs.length === 1 && typeof outputs[0]?.recipient === "string" ? ` to ${shortAddress(outputs[0].recipient)}` : ""}.` : "Send money, without saying where.",
      facts, findings, floor: "caution",
      gets: ["The finished payment. Some wallets, like 1AM, send it right away. It cannot be undone after that"],
      keeps: ["Your recovery phrase and keys", "The rest of your balance"],
      approve: "Approve payment",
      recipients: outputs.map((o) => o?.recipient).filter((r) => parseAddress(r).ok),
    };
  },

  makeIntent({ args, network, known, balances }) {
    const gives = list(args[0]);
    const receives = list(args[1]);
    const findings = [];
    if (gives.length && !receives.length) findings.push(note("critical", "one-sided", "You would give tokens and this trade shows nothing coming back to you."));
    if (!gives.length && !receives.length) findings.push(note("critical", "empty", "The trade does not say what is given or received."));
    for (const entry of [...gives, ...receives]) {
      const amount = toAmount(entry?.value);
      if (amount === null || amount <= 0n) findings.push(note("critical", "bad-amount", "An amount is missing or not valid."));
    }
    findings.push(...checkShare(gives, balances));
    for (const out of receives) {
      findings.push(...checkRecipient(out?.recipient, out?.kind, network, known).filter((f) => f.code !== "new-recipient"));
    }
    if (receives.length) findings.push(note("caution", "receiver", "Check that the receiving address below is yours."));
    return {
      title: "Offer a trade",
      summary: gives.length ? `Offer ${totals(gives)}${receives.length ? ` for ${totals(receives)}` : " for nothing"}.` : "Create a trade offer.",
      facts: [
        { label: "You give", value: gives.length ? totals(gives) : "Nothing listed", strong: true },
        { label: "You get", value: receives.length ? totals(receives) : "Nothing", strong: true },
        ...receives.map((r) => ({ label: "Received at", value: String(r?.recipient ?? "Not given"), mono: true })),
      ],
      findings, floor: "caution",
      gets: ["A signed offer that anyone holding it can complete"],
      keeps: ["Your recovery phrase and keys", "The rest of your balance"],
      approve: "Approve offer",
    };
  },

  signData({ args, site }) {
    const [data, options] = args;
    const encoding = options?.encoding ?? "text";
    let message = null;
    if (typeof data === "string" && data) {
      if (encoding === "text") message = data;
      else {
        const bytes = encoding === "hex" ? fromHex(data) : fromBase64(data);
        try { message = bytes?.length ? new TextDecoder("utf-8", { fatal: true }).decode(bytes) : null; } catch { message = null; }
        if (message !== null && HIDDEN_CHARS.test(message)) message = null;
      }
    }
    const findings = [];
    if (typeof data !== "string" || !data) findings.push(note("critical", "empty", "The site did not say what you would be signing."));
    else if (message === null) findings.push(note("danger", "unreadable", "This is coded data, not a message a person can read. Only sign it if you know exactly what it is."));
    else {
      if (encoding !== "text") findings.push(note("info", "decoded", "The site sent this message in coded form. Moonshroud decoded it so you can read it."));
      if (HIDDEN_CHARS.test(message)) findings.push(note("danger", "hidden", "The message contains invisible characters that can hide or reorder words. They are marked below."));
      if (/^[0-9a-f]{40,}$/i.test(message.trim())) findings.push(note("danger", "unreadable", "The message is a long code. You cannot tell from it what you are agreeing to."));
      const own = site.host.split(":")[0];
      const named = [...message.matchAll(/https?:\/\/([a-z0-9.-]+)/gi), ...message.matchAll(/^([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)? wants you to sign in/gim)].map((m) => m[1].toLowerCase());
      const other = named.find((h) => h !== own && !own.endsWith(`.${h}`) && !h.endsWith(`.${own}`));
      if (other) findings.push(note("danger", "other-site", `The message talks about ${other}, but the request comes from ${own}. Your signature could be used to sign in there as you.`));
    }
    return {
      title: "Sign a message",
      summary: "Sign a message with your public key.",
      facts: [{ label: "Message", value: message === null ? String(data ?? "Not given") : revealHidden(message), block: true }],
      findings, floor: "caution",
      gets: ["Your signature, which proves you agreed to this exact text", "Your public key, which links to your public address"],
      keeps: ["Your recovery phrase and keys"],
      approve: "Sign message",
    };
  },

  balanceUnsealedTransaction: (ctx) => transactionReview(ctx, "Pay for a transaction", "Use your wallet to pay for a transaction this site built."),
  balanceSealedTransaction: (ctx) => transactionReview(ctx, "Pay for a transaction", "Use your wallet to complete and pay for a transaction this site built."),
  submitTransaction(ctx) {
    const review = transactionReview(ctx, "Send a transaction", "Send a finished transaction to the network. This cannot be undone.");
    review.findings.push(note("caution", "unseen", "You have not approved this transaction on this site before now."));
    review.approve = "Send transaction";
    return review;
  },

  getProvingProvider: () => ({
    title: "Use your wallet to create proofs",
    summary: "Let this site ask your wallet to create zero-knowledge proofs.",
    findings: [], gets: ["Finished proofs, which show a statement is true without the details"],
    keeps: ["Your balances, addresses and keys"],
    facts: [{ label: "Good to know", value: "The private details the site puts in a proof pass through your wallet’s proving service." }],
    approve: "Allow",
  }),
};

function transactionReview({ args, method }, title, summary) {
  const hasTx = typeof args[0] === "string" && args[0].length > 0;
  const paysFee = method !== "submitTransaction" && args[1]?.payFees !== false;
  return {
    title, summary, floor: "caution",
    findings: hasTx ? [] : [note("critical", "empty", "The request contains no transaction.")],
    facts: method === "submitTransaction" ? [] : [{ label: "Network fee", value: paysFee ? "Paid by you, in DUST" : "Not paid by you" }],
    gets: [method === "submitTransaction" ? "Confirmation that the transaction was sent" : "A transaction your wallet has paid for, ready to send"],
    keeps: ["Your recovery phrase and keys"],
    approve: "Approve transaction",
    transaction: hasTx ? args[0] : null,
  };
}

// request: { method, args (tagged text), origin, top, network, walletName }
// context: { known: recipients paid before, firstVisit: boolean }
export function assess(request, context = {}) {
  const site = inspectSite(request.origin);
  let args = [];
  let broken = false;
  try { args = decodeArgs(request.args); } catch { broken = true; }
  const ctx = { args, method: request.method, network: request.network, host: site.host, site, known: context.known ?? [], balances: context.balances };

  let review;
  if (Object.hasOwn(READS, request.method)) {
    const read = READS[request.method];
    review = { title: read.title, summary: `${site.host} wants to ${read.title[0].toLowerCase()}${read.title.slice(1)}.`, gets: read.gets, keeps: [...read.keeps, "Your recovery phrase and keys"], findings: [note("info", "why", read.why)], approve: "Allow" };
    if (request.method === "getTxHistory" || request.method === "getUnshieldedAddress") review.floor = "caution";
  } else if (Object.hasOwn(HANDLERS, request.method)) {
    review = HANDLERS[request.method](ctx);
  } else {
    review = { title: "Unrecognised request", summary: `This site called “${shorten(revealHidden(String(request.method)), 40, 10)}”, which is not a standard Midnight wallet request.`, gets: ["Unknown"], keeps: [], findings: [note("danger", "unknown", "Moonshroud cannot tell what this does.")], facts: [], approve: "Allow anyway" };
  }
  review.findings = [...site.findings, ...review.findings];
  if (broken) review.findings.push(note("critical", "broken", "The details of this request could not be read."));
  if (request.top && request.top !== request.origin) {
    const outer = inspectSite(request.top).host;
    review.findings.push(note("danger", "embedded", `This request comes from ${site.host}, which is running inside a page on ${outer}.`));
  }
  if (context.firstVisit && !site.local) review.findings.push(note("info", "first-visit", "This is the first time this site has asked for your wallet."));
  return finish({
    facts: [], recipients: [], transaction: null, ...review,
    host: site.host, contracts: [], official: site.official?.name ?? null, network: networkInfo(request.network),
    canRemember: canRemember(request.method), raw: broken ? String(request.args) : showArgs(args),
    known: KNOWN.has(request.method), requestNetwork: request.network, method: request.method,
  });
}

function finish(review) {
  const order = (f) => -LEVELS.indexOf(f.level);
  const findings = [...review.findings].sort((a, b) => order(a) - order(b));
  return { ...review, findings, level: worst(findings, review.floor) };
}

// Adds what was found inside the transaction once it has been opened.
export function withTransaction(review, tx, context = {}) {
  if (!tx.ok) {
    return finish({ ...review, findings: [...review.findings, note("danger", "sealed", `${tx.reason} You would be approving something Moonshroud cannot check.`)] });
  }
  const known = context.known ?? [];
  const findings = [...review.findings];
  const facts = [];
  const submitting = review.method === "submitTransaction";
  if (!submitting) {
    facts.push({ label: "You pay", value: tx.walletPays.length ? totals(tx.walletPays) : "No tokens, apart from any network fee", strong: true });
    if (tx.walletGets.length) facts.push({ label: "Left over for you", value: totals(tx.walletGets), strong: true });
    if (tx.walletPays.length && !tx.calls.length && !tx.deploys.length) findings.push(note("danger", "plain-payment", "This is a payment out of your wallet. It does not use any app contract."));
    findings.push(...checkShare(tx.walletPays, context.balances));
    // The wallet pays for the public payments in here, not only the contract.
    const direct = tx.outputs.filter((out) => tx.walletPays.some((pay) => pay.kind === "unshielded" && pay.type === out.type));
    if (direct.length && tx.calls.length) findings.push(note("caution", "side-payment", `Besides the contract, ${totals(direct.map((out) => ({ ...out, kind: "unshielded" })))} goes straight to ${direct.length === 1 ? "an address" : `${direct.length} addresses`}. Check that you expect that.`));
  }
  if (!tx.calls.every((call) => plainName(call.entryPoint))) findings.push(note("danger", "odd-name", "The site gave an action a name no ordinary contract has. It may be worded to mislead you."));
  if (tx.ownCoins.length && !submitting) findings.push(note("danger", "own-coins", `The site chose ${totals(tx.ownCoins)} of coins to spend itself and needs your wallet to sign them away. Normal sites leave that choice to your wallet.`));
  if (tx.gainCanFail && !submitting) findings.push(note("danger", "gain-can-fail", "What you would get is in a part that can fail while your payment still goes through."));
  const used = context.contracts ?? [];
  if (used.length && tx.calls.some((call) => !used.includes(call.address))) findings.push(note("caution", "new-contract", "This site is using a contract you have not approved here before. Sites do add contracts, but a hacked site can swap in its own."));
  for (const call of tx.calls) facts.push({ label: "Runs", value: `${actionName(call.entryPoint)} on contract ${shorten(call.address, 10, 8)}` });
  for (const deploy of tx.deploys) facts.push({ label: "Creates", value: `New contract ${shorten(deploy.address, 10, 8)}` });
  for (const update of tx.updates) facts.push({ label: "Changes", value: `Rules of contract ${shorten(update.address, 10, 8)}` });
  for (const out of tx.outputs) {
    facts.push({ label: "Public payment", value: `${tokenAmount(out.value, out.type, "unshielded")} to ${out.recipient}`, mono: true });
    const twin = findLookalike(out.recipient, known);
    if (twin) findings.push(note("critical", "lookalike", `One payment goes to an address that starts and ends like one you have paid before (${shortAddress(twin)}), but is different.`));
  }
  if (tx.shieldedOutputs) {
    facts.push({ label: "Private payments", value: `${tx.shieldedOutputs}, with hidden amounts and recipients` });
    findings.push(note("info", "private-parts", "Private payments hide who is paid, even from Moonshroud. The amount you pay above still counts them."));
  }
  if (tx.claimsRewards) facts.push({ label: "Claims", value: `${tokenAmount(tx.claimsRewards.value, "0".repeat(64), "unshielded")} in rewards` });
  if (tx.updates.length) findings.push(note("danger", "maintenance", "This changes how a contract works. Only its owner should ever need to do that."));
  if (tx.dustChanges.length) findings.push(note("danger", "dust", tx.dustChanges.some((d) => d.stops) ? "This stops a NIGHT balance from producing DUST, which pays network fees." : "This changes which address receives the DUST that a NIGHT balance produces. A scam could redirect yours."));
  if (tx.network && tx.network !== review.requestNetwork) findings.push(note("critical", "wrong-network", `The transaction is for ${networkInfo(tx.network).label}, but the site connected on ${networkInfo(review.requestNetwork).label}.`));
  const does = tx.calls.length ? `Run ${tx.calls.map((c) => actionName(c.entryPoint)).join(", ")}` : tx.deploys.length ? "Create a contract" : tx.updates.length ? "Change a contract" : tx.claimsRewards ? "Claim rewards" : "Make a payment";
  const onlyPays = tx.walletPays.length && !tx.calls.length && !tx.deploys.length && !tx.updates.length && !tx.claimsRewards;
  const summary = submitting ? `${does}. This is the final step and cannot be undone.` : onlyPays ? `Take ${totals(tx.walletPays)} from your wallet.` : tx.walletPays.length ? `${does} and pay ${totals(tx.walletPays)}.` : `${does}. No tokens leave your wallet, apart from any network fee.`;
  return finish({ ...review, summary, facts: [...facts, ...review.facts], findings, contracts: tx.calls.map((call) => call.address) });
}
