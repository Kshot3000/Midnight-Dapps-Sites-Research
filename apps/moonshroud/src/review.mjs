// Moonshroud request-review core (CLAUDE-SHROUD-1, slice 1).
//
// Pure, dependency-free model of the review screen Moonshroud puts in
// front of every Midnight request a site makes through the DApp
// Connector API (pinned 4.1.0). Given one schematic request it answers
// three questions in plain terms:
//
//   SHARES        — what the site learns if the user approves
//   PROVES        — what is proven without revealing the underlying data
//   KEEPS PRIVATE — what never leaves the user's side in this request
//
// and a risk level. The default is always REJECT: a review never
// approves anything by itself, it only informs the user's decision.
//
// Honesty boundaries (from research/moonshroud-feasibility.md, GROK-31):
// - The connector carries NO origin field and has NO credential
//   presentation method. Origin binding and `presentCredential` below
//   are INVENTED surface, marked as such wherever they appear.
// - This core reviews only requests that arrive through the wallet
//   connection (`window.midnight`). It cannot see — and never claims to
//   see — what a user types, pastes or uploads into a page directly.
// - A local vault is a local security claim, not on-chain privacy.
//   Nothing in this file touches a vault, a wallet, or a network.

export const CONNECTOR_VERSION = "4.1.0";

// Networks this project ever submits to. Anything else is blocked:
// Midnight mainnet is not deployed for this work, and no slice of this
// project moves mainnet funds.
// The gate list itself is frozen (CLAUDE-SHROUD-116): this array
// is the very list isTestnet reads, and it was handed out live —
// any holder of the import could push "mainnet" into it and a
// mainnet submission stopped being blocked (probe on main
// 3f217d9: risk blocked -> high after TESTNETS.push("mainnet")).
// The reviewed-method list below is frozen for the same reason.
export const TESTNETS = Object.freeze(["preview", "preprod"]);

// A network counts only as the exact string (CLAUDE-SHROUD-95):
// String() coercion let ["preview"] and an object whose toString
// returns "preview" pass the testnet gate below, so a malformed
// request reviewed as if it were genuinely on Preview. Genuine
// strings still match case-insensitively, as before.
function isTestnet(network) {
  return typeof network === "string" && TESTNETS.includes(network.toLowerCase());
}

// How a network is NAMED anywhere a review is shown (the blocked
// warning since CLAUDE-SHROUD-95, the rendered header since
// CLAUDE-SHROUD-96): a string names itself; anything else is named
// by its JSON shape, never by its coercion — ["preview"] must not
// read as the string "preview" in ANY line of the review, header
// included. formatReview printed the raw network through template
// coercion, so a blocked malformed network's header still read
// "on preview", indistinguishable from a genuine Preview request
// (probe on main 69fda3c). Exported for the review page UI
// (CLAUDE-SHROUD-102), which rendered its own header and its
// mediation log from the raw network and so kept the coercion
// defect on the page after the core's formatter was fixed.
// The JSON shape of a non-string value (CLAUDE-SHROUD-104):
// JSON.stringify itself throws on values JSON cannot serialize
// (a BigInt, a circular structure), so the shape rule threw
// inside reviewRequest and a malformed request got no review at
// all instead of a blocked one named safely (probe on main
// 64c02a0). A value with no JSON shape — unserializable, or a
// symbol/function, which stringify to undefined — is named by an
// unserializable-type tag, which no genuine string value can
// read as.
function shapeLabel(value) {
  try {
    return JSON.stringify(value) ?? `(unserializable ${typeof value})`;
  } catch {
    return `(unserializable ${typeof value})`;
  }
}

// A value the review record holds is snapshotted at review time
// (CLAUDE-SHROUD-117): the network was the one field reviewRequest
// stored by reference — `review.network = req.network` itself —
// so whoever supplied the request could rewrite the record after
// it was issued by mutating that value in place: a blocked review
// of the array ["preview"] read ["PREVIEW-LOOKALIKE"] in its own
// formatted header once the caller rewrote the array (probe on
// main 041a99a). Every other field the review carries is a string
// extracted at review time (the origin normalised, the details
// trimmed, the method labelled); the network is now deep-copied
// the same way — arrays and plain values copied all the way down,
// a cycle copied as a cycle pointing at the copy, and anything
// that is not an object (a string, a BigInt, a function) carried
// as itself, since only objects can be mutated in place.
function snapshotValue(value, seen = new Map()) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  const copy = Array.isArray(value) ? [] : {};
  seen.set(value, copy);
  for (const key of Object.keys(value)) copy[key] = snapshotValue(value[key], seen);
  return copy;
}

export function networkLabel(network, unsetLabel) {
  if (typeof network === "string") return network;
  if (network == null) return unsetLabel;
  return shapeLabel(network);
}

// How a method is NAMED when it is not a string (CLAUDE-SHROUD-100):
// slice 94 sent non-string methods down the unknown-method path
// but named them by String() coercion — ["connect"] was labelled
// "connect", so the formatted header read "Request: connect
// from …", identical to a genuine connect review's header, and
// the warning called it an unknown method named "connect", a
// method that IS known (probe on main 33ba5db). The slice-95/96
// rule applies to every field: a non-string value is named by
// its JSON shape, never by its coercion. Exported for the
// mediation layer's error log (CLAUDE-SHROUD-101), which names a
// request that failed before review by this same rule.
export function methodLabel(method) {
  // A string method is named trimmed (CLAUDE-SHROUD-128): every
  // other string the review shows is shown as judged — the origin
  // trimmed (slice 97), the shown details trimmed (slice 98), a
  // usage hint's method names trimmed (slice 99) — and the wallet
  // stub records and answers the trimmed method (slice 126), but
  // this label returned a string method as itself, so a padded
  // unknown method (" connect ") was headed "Request:  connect
  // from ...", warned as unknown method " connect ", and recorded
  // in the mediation log under " connect " — a name carrying
  // padding no other layer keeps (probe on main dde8306). The
  // name shown is the name that counted: the trimmed string. A
  // padded known name still takes the unknown-method path and
  // stays blocked (the exact-string rule, slice 94) — only its
  // naming is normalised, never its judgement.
  if (typeof method === "string") return method.trim();
  return shapeLabel(method);
}

const BLOCKED = "blocked";
const HIGH = "high";
const MEDIUM = "medium";
const LOW = "low";

// An origin counts only when it is a non-blank string (CLAUDE-SHROUD-16,
// GROK-61 F1): "" or whitespace is no origin at all, exactly like
// null / undefined — a blank origin must never review as a real one.
// The origin that counts is the TRIMMED string (CLAUDE-SHROUD-97):
// slice 16 judged by the trimmed value but returned the raw one, so
// a padded origin (" https://x.example ") was displayed, logged and
// compared with its padding intact — the origin shown was not the
// origin that had been judged.
export function normalizeOrigin(origin) {
  return typeof origin === "string" && origin.trim() ? origin.trim() : null;
}

// An amount counts as shown only when it carries visible content
// (CLAUDE-SHROUD-44): a number (0 included, as slice 40 held) or a
// non-blank string. Missing, null, blank-string and NaN amounts are
// no amount at all, exactly like a blank origin (slice 16). A
// non-scalar amount is no amount either (CLAUDE-SHROUD-45): a
// boolean, object or array slipped past the fallthrough and listed
// under Shares as "true" / "[object Object]" / "" — none of which
// tells the user how much would move.
// A shown detail is displayed TRIMMED (CLAUDE-SHROUD-98): every
// detail above is judged by its trimmed value (blank counts as
// not shown), but the shares/proves lines printed the raw string,
// so a padded recipient, amount, message, transaction, claim or
// contract was shown with padding the judgement had discarded —
// the slice-97 origin defect in every detail field. The value
// shown is now the value judged.
function amountShown(amount) {
  if (typeof amount === "string") return amount.trim().length > 0;
  if (typeof amount === "number") return Number.isFinite(amount);
  return false;
}

function base(method, origin) {
  return {
    method,
    origin: normalizeOrigin(origin),
    shares: [],
    proves: [],
    keepsPrivate: [],
    warnings: [],
    invented: [],
  };
}

const REVIEWERS = {
  // connect(networkId): in 4.1.0 this hands over NO address — the site
  // learns a wallet is connected and which network it agreed to.
  // Addresses leave only through the get*Address calls below, each of
  // which gets its own review (GROK-57 F4).
  connect(req) {
    const r = base("connect", req.origin);
    r.shares.push("that a wallet is connected, and the network it connected to");
    r.keepsPrivate.push("your wallet addresses — connect() hands over none; each address read is reviewed separately");
    r.keepsPrivate.push("your seed phrase and private keys (never shared, ever)");
    r.keepsPrivate.push("your browsing history and saved sign-ins (vault stays local)");
    r.warnings.push("connecting identifies this wallet to the site for the whole session");
    return r;
  },

  hintUsage(req) {
    const r = base("hintUsage", req.origin);
    // The methods are the detail being shared (CLAUDE-SHROUD-54,
    // GROK-79 F5): list them when the request names them — a
    // non-empty array of non-blank strings, shown as named — and
    // otherwise say no method list is shown, instead of claiming
    // a list is shared that the user cannot see. A usage hint
    // grants no access, so the review stays low either way.
    const p = req.params ?? {};
    // The method names are shown details (CLAUDE-SHROUD-99):
    // slice 54 filtered them by their trimmed value but slice 98's
    // trim-on-display pass missed this list — the names were joined
    // raw, so a padded name ("  connect  ") displayed with padding
    // the filter had discarded. The names shown are the names
    // judged: trimmed.
    const methods = Array.isArray(p.methods)
      ? p.methods.filter((m) => typeof m === "string" && m.trim()).map((m) => m.trim())
      : [];
    if (methods.length) {
      r.shares.push(`which connector methods the site says it intends to use: ${methods.join(", ")}`);
    } else {
      r.shares.push("that the site says it intends to use connector methods — no method list is shown in this request");
    }
    r.keepsPrivate.push("everything else — a usage hint grants no access by itself");
    return r;
  },

  getConnectionStatus(req) {
    const r = base("getConnectionStatus", req.origin);
    r.shares.push("whether the wallet is currently connected");
    r.keepsPrivate.push("your addresses, balances and history");
    return r;
  },

  getConfiguration(req) {
    const r = base("getConfiguration", req.origin);
    r.shares.push("the wallet's network configuration (which network it is set to)");
    r.keepsPrivate.push("your addresses, balances and history");
    return r;
  },

  getShieldedAddresses(req) {
    const r = base("getShieldedAddresses", req.origin);
    r.shares.push("your shielded address for this session");
    r.keepsPrivate.push("which transactions and balances belong to that address");
    r.warnings.push("a shielded address you hand to a site can be recognised by that site on later visits");
    return r;
  },

  getUnshieldedAddress(req) {
    const r = base("getUnshieldedAddress", req.origin);
    r.shares.push("your unshielded wallet address (public, linkable across sites)");
    r.keepsPrivate.push("your shielded addresses and private state");
    r.warnings.push("the unshielded address is public and linkable — every site you give it to can correlate you");
    return r;
  },

  getShieldedBalances(req) {
    const r = base("getShieldedBalances", req.origin);
    r.shares.push("your shielded balance totals");
    r.keepsPrivate.push("which transactions built those balances");
    return r;
  },

  getUnshieldedBalances(req) {
    const r = base("getUnshieldedBalances", req.origin);
    r.shares.push("your unshielded balance totals");
    r.shares.push("the unshielded address those balances belong to (public, linkable)");
    r.warnings.push("unshielded balances are public-chain data; the site can correlate them");
    return r;
  },

  getDustBalance(req) {
    const r = base("getDustBalance", req.origin);
    r.shares.push("your DUST balance total (fee capacity)");
    r.keepsPrivate.push("the NIGHT that generates that DUST and its registration state");
    return r;
  },

  getDustAddress(req) {
    const r = base("getDustAddress", req.origin);
    r.shares.push("your DUST address");
    r.keepsPrivate.push("your shielded and unshielded addresses");
    r.warnings.push("a DUST address you hand to a site can be recognised by that site on later visits");
    return r;
  },

  getTxHistory(req) {
    const r = base("getTxHistory", req.origin);
    r.shares.push("your transaction history entries the wallet returns");
    r.keepsPrivate.push("witness data and private state behind those transactions");
    r.warnings.push("transaction history is a rich fingerprint — a site can correlate it across visits");
    return r;
  },

  balanceUnsealedTransaction(req) {
    const r = base("balanceUnsealedTransaction", req.origin);
    // The transaction is the whole thing being balanced
    // (CLAUDE-SHROUD-43): with none shown — missing, blank (blank
    // counts as none, as with origins since slice 16) or not a
    // string — the review cannot claim it balances, so it warns at
    // reject level and lists no proof.
    const p = req.params ?? {};
    if (typeof p.transaction === "string" && p.transaction.trim()) {
      r.shares.push(`the transaction being balanced: ${p.transaction.trim()}`);
      r.shares.push("the transaction's public inputs and fee (DUST) structure");
      r.proves.push("the transaction balances — inputs cover outputs plus fees");
    } else {
      r.warnings.push("no transaction is shown: you cannot see what this request would balance — reject");
    }
    r.keepsPrivate.push("your private state and witness data stay in the wallet");
    return r;
  },

  balanceSealedTransaction(req) {
    const r = base("balanceSealedTransaction", req.origin);
    const p = req.params ?? {};
    if (typeof p.transaction === "string" && p.transaction.trim()) {
      r.shares.push(`the transaction being balanced: ${p.transaction.trim()}`);
      r.shares.push("the transaction's public inputs and fee (DUST) structure");
      r.proves.push("the transaction balances — inputs cover outputs plus fees");
    } else {
      r.warnings.push("no transaction is shown: you cannot see what this request would balance — reject");
    }
    r.keepsPrivate.push("your private state and witness data stay in the wallet");
    return r;
  },

  makeTransfer(req) {
    const r = base("makeTransfer", req.origin);
    const p = req.params ?? {};
    // A transfer whose destination or size is not shown cannot be
    // judged (CLAUDE-SHROUD-40): a blank recipient is no recipient,
    // exactly like a blank origin (slice 16), and a missing amount
    // hides how much would move. Both are reject-level warnings.
    // A blank amount is no amount either (CLAUDE-SHROUD-44): a
    // whitespace-only string slipped past the slice-40 check and
    // listed as the amount shown.
    if (typeof p.recipient === "string" && p.recipient.trim()) r.shares.push(`the recipient: ${p.recipient.trim()}`);
    else r.warnings.push("no recipient is shown: you cannot see where this transfer would go — reject");
    if (amountShown(p.amount)) r.shares.push(`the amount: ${typeof p.amount === "string" ? p.amount.trim() : p.amount}`);
    else r.warnings.push("no amount is shown: you cannot see how much this transfer would move — reject");
    r.keepsPrivate.push("your remaining balance and other holdings");
    r.warnings.push("a transfer the user approves here is final once submitted");
    return r;
  },

  makeIntent(req) {
    const r = base("makeIntent", req.origin);
    const p = req.params ?? {};
    if (typeof p.recipient === "string" && p.recipient.trim()) r.shares.push(`the intended recipient: ${p.recipient.trim()}`);
    else r.warnings.push("no intended recipient is shown: you cannot see where this intent would send value — reject");
    if (amountShown(p.amount)) r.shares.push(`the intended amount: ${typeof p.amount === "string" ? p.amount.trim() : p.amount}`);
    else r.warnings.push("no intended amount is shown: you cannot see how much this intent would move — reject");
    r.keepsPrivate.push("your remaining balance and other holdings");
    r.warnings.push("an intent the user approves here is final once submitted");
    return r;
  },

  // signData signs with the UNSHIELDED key: the signature itself is
  // linkable to the user's unshielded address (GROK-31, issue #114).
  signData(req) {
    const r = base("signData", req.origin);
    const p = req.params ?? {};
    r.shares.push("a signature over the site's message");
    // The message itself is part of what the user is judging
    // (CLAUDE-SHROUD-40): show it when the request carries one, and
    // treat its absence as reject-level — never sign what you
    // cannot read.
    if (typeof p.message === "string" && p.message.trim()) r.shares.push(`the message being signed: ${p.message.trim()}`);
    else r.warnings.push("the message you would be signing is not shown: never sign what you cannot read — reject");
    r.warnings.push(
      "the signature is made with your unshielded key and is linkable to your unshielded address",
    );
    r.keepsPrivate.push("the private key itself (only the signature leaves)");
    return r;
  },

  // getProvingProvider: the wallet supplies the proving provider; the
  // wallet sees a serialized preimage, NOT a labelled disclosure list.
  // The plain-language disclosure summary this review shows is
  // INVENTED surface (GROK-31) and marked as such.
  getProvingProvider(req) {
    const r = base("getProvingProvider", req.origin);
    const p = req.params ?? {};
    r.invented.push(
      "a plain-language disclosure summary for a proof: the wallet sees a serialized preimage, not a labelled list of what the proof discloses — this summary is Moonshroud's invented surface",
    );
    // The proof is built from a transaction, so that transaction
    // must be shown (CLAUDE-SHROUD-46): slice 43 covered the balance
    // and submit reviews, but this one still asserted a proof and
    // its public inputs for a transaction the request never showed —
    // missing, blank (blank counts as none, as with origins since
    // slice 16) or not a string — and reviewed it low with no
    // warnings. With none shown it warns at reject level and lists
    // no proof share and no circuit proof.
    if (typeof p.transaction === "string" && p.transaction.trim()) {
      r.shares.push(`the transaction being proved: ${p.transaction.trim()}`);
      r.shares.push("the resulting zero-knowledge proof and the transaction's public inputs");
      r.proves.push("the transaction's circuits hold, without revealing the witnesses");
    } else {
      r.warnings.push("no transaction is shown: you cannot see what this request would prove — reject");
    }
    r.keepsPrivate.push("every witness value the proof was built from");
    return r;
  },

  submitTransaction(req) {
    const r = base("submitTransaction", req.origin);
    // Submission is final, so the transaction being submitted must
    // be shown (CLAUDE-SHROUD-43): with none shown the review lists
    // nothing as shared and warns at reject level.
    const p = req.params ?? {};
    if (typeof p.transaction === "string" && p.transaction.trim()) {
      r.shares.push(`the transaction being submitted: ${p.transaction.trim()}`);
      r.shares.push("the proved transaction, submitted to the network the wallet is set to");
    } else {
      r.warnings.push("no transaction is shown: you cannot see what this request would submit — reject");
    }
    r.keepsPrivate.push("nothing new — submission reveals only what the proof already carries");
    return r;
  },

  // INVENTED: DApp Connector 4.1.0 has no credential-presentation
  // method. This models the NightPass presentation Moonshroud would
  // mediate: holder-started, holder-approved, bound to a fresh
  // challenge and to the requesting origin the browser itself saw.
  presentCredential(req) {
    const r = base("presentCredential", req.origin);
    const p = req.params ?? {};
    r.invented.push(
      "presentCredential is not a DApp Connector 4.1.0 method — it is the presentation surface Moonshroud would add",
    );
    r.invented.push("origin binding: the connector carries no origin; only the browser knows it");
    // The claim is the whole thing the user is being asked to prove
    // (CLAUDE-SHROUD-42): a presentation with no claim shown — missing,
    // or blank, which counts as no claim exactly like a blank origin
    // (slice 16) — cannot be judged, so it warns at reject level and
    // proves nothing is listed.
    if (typeof p.claim === "string" && p.claim.trim()) r.proves.push(`the claim "${p.claim.trim()}" holds for your credential — yes/no only`);
    else r.warnings.push("no claim is shown: you cannot see what this presentation would prove about you — reject");
    // The challenge counts as answered only when one is actually
    // shown (CLAUDE-SHROUD-45): with no challenge in the request —
    // missing, blank or not a string — this line claimed a
    // challenge had been answered when none had, the slice-43
    // defect in the presentation review. A shown challenge is
    // listed whether or not it is fresh; freshness is the warning
    // below, not the share.
    if (typeof p.challenge === "string" && p.challenge.trim()) {
      r.shares.push("the challenge that was answered (public once presented)");
    }
    // The contract counts as shown only when the request names
    // one (CLAUDE-SHROUD-54, GROK-79 F4): a non-blank string in
    // params.contract, shown by name. Otherwise say the contract
    // is not shown, instead of listing a NightPass contract the
    // user cannot see.
    if (typeof p.contract === "string" && p.contract.trim()) {
      r.shares.push(`which NightPass contract the credential belongs to: ${p.contract.trim()} (public)`);
    } else {
      r.shares.push("the NightPass contract the credential belongs to is not shown in this request");
    }
    r.keepsPrivate.push("the credential itself and every attribute behind the claim");
    r.keepsPrivate.push("your identity — the verifier learns the boolean, nothing else");
    // A blank challenge is no challenge (CLAUDE-SHROUD-44): a
    // whitespace-only string is truthy, so it slipped past this
    // check and a presentation bound to nothing reviewed clean.
    if (typeof p.challenge !== "string" || !p.challenge.trim() || p.challengeFresh !== true) {
      r.warnings.push("no fresh challenge: a presentation without one can be replayed — reject");
    }
    if (normalizeOrigin(req.origin) == null) {
      r.warnings.push("no origin at all: a presentation cannot be bound to the site asking for it — reject");
    }
    if (p.originMatchesTab !== true) {
      r.warnings.push("the requesting origin does not match the active tab — reject");
    }
    return r;
  },
};

export const REVIEWED_METHODS = Object.freeze(Object.keys(REVIEWERS));

function riskOf(review, req) {
  if (!isTestnet(req.network)) return BLOCKED;
  // A method counts only as the exact string (CLAUDE-SHROUD-94):
  // hasOwn coerces its key, so ["connect"] would otherwise count
  // as the known connect method.
  if (typeof req.method !== "string" || !Object.hasOwn(REVIEWERS, req.method)) return BLOCKED;
  if (review.warnings.some((w) => w.endsWith("— reject"))) return HIGH;
  if (review.method === "makeTransfer" || review.method === "makeIntent" || review.method === "signData") return HIGH;
  if (review.warnings.length > 0) return MEDIUM;
  return LOW;
}

// Review one schematic request:
//   { method, origin, network, params }
// Returns the disclosure breakdown plus:
//   risk           — "blocked" | "high" | "medium" | "low"
//   defaultAction  — always "reject": approval is the user's act,
//                    never the reviewer's.
export function reviewRequest(req) {
  if (!req || typeof req !== "object") throw new Error("request must be an object");
  if (!req.method) throw new Error("request.method is required");
  // A method counts only as the exact string (CLAUDE-SHROUD-94):
  // Object.hasOwn coerces its key, so a request whose method is
  // ["connect"] ran the real connect reviewer and reviewed at
  // medium risk on a testnet — a malformed request presented as
  // a genuine connector call (probe on main 6c1c39e). Non-string
  // methods take the unknown-method path under a string label —
  // their JSON shape, never their coercion (CLAUDE-SHROUD-100) —
  // so the review's method field is always a string.
  const reviewer = typeof req.method === "string" && Object.hasOwn(REVIEWERS, req.method) ? REVIEWERS[req.method] : undefined;
  const review = reviewer
    ? reviewer(req)
    : { ...base(methodLabel(req.method), req.origin), warnings: [`unknown method "${methodLabel(req.method)}" — not a DApp Connector ${CONNECTOR_VERSION} call Moonshroud reviews`] };
  review.invented.push(
    "the origin shown is the one the browser would observe; in this simulator it is sample data supplied with the request",
  );
  if (normalizeOrigin(req.origin) == null) {
    review.warnings.push("no origin supplied: the connector carries none — only the browser can bind a request to its origin");
  }
  // The network is snapshotted, never held by reference
  // (CLAUDE-SHROUD-117, see snapshotValue above).
  review.network = snapshotValue(req.network ?? null);
  review.risk = riskOf(review, req);
  if (review.risk === BLOCKED && !isTestnet(req.network)) {
    // A non-string network is named by its JSON shape, not its
    // coercion (CLAUDE-SHROUD-95): ["preview"] must not read as
    // the string "preview" in the warning that blocks it.
    review.warnings.push(
      `network "${networkLabel(req.network, "(unset)")}" is not a labelled testnet (Preview / Preprod) — blocked`,
    );
  }
  review.defaultAction = "reject";
  return review;
}

export function formatReview(review) {
  const lines = [];
  lines.push(`Request: ${review.method} from ${review.origin ?? "(no origin)"} on ${networkLabel(review.network, "(no network)")}`);
  lines.push(`Risk: ${review.risk} — default action: ${review.defaultAction} (approval is yours alone)`);
  const section = (title, items) => {
    if (items.length === 0) return;
    lines.push(`${title}:`);
    for (const item of items) lines.push(`  - ${item}`);
  };
  section("Shares", review.shares);
  section("Proves", review.proves);
  section("Keeps private", review.keepsPrivate);
  section("Warnings", review.warnings);
  section("Invented surface", review.invented);
  return lines.join("\n");
}
