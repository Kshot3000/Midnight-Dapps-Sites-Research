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
export const TESTNETS = ["preview", "preprod"];

const BLOCKED = "blocked";
const HIGH = "high";
const MEDIUM = "medium";
const LOW = "low";

function base(method, origin) {
  return {
    method,
    origin: origin ?? null,
    shares: [],
    proves: [],
    keepsPrivate: [],
    warnings: [],
    invented: [],
  };
}

const REVIEWERS = {
  // connect(): the site learns the wallet exists and receives the
  // wallet's addresses for the session. The unshielded address is
  // public and linkable across sites — that is the honest cost of
  // connecting, stated on the review screen.
  connect(req) {
    const r = base("connect", req.origin);
    r.shares.push("your unshielded wallet address (public, linkable across sites)");
    r.shares.push("your shielded address for this session");
    r.keepsPrivate.push("your seed phrase and private keys (never shared, ever)");
    r.keepsPrivate.push("your browsing history and saved sign-ins (vault stays local)");
    r.warnings.push("connecting identifies this wallet to the site for the whole session");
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

  balanceTransaction(req) {
    const r = base("balanceTransaction", req.origin);
    r.shares.push("the transaction's public inputs and fee (DUST) structure");
    r.proves.push("the transaction balances — inputs cover outputs plus fees");
    r.keepsPrivate.push("your private state and witness data stay in the wallet");
    return r;
  },

  transferTransaction(req) {
    const r = base("transferTransaction", req.origin);
    const p = req.params ?? {};
    if (p.recipient) r.shares.push(`the recipient: ${p.recipient}`);
    if (p.amount !== undefined) r.shares.push(`the amount: ${p.amount}`);
    r.keepsPrivate.push("your remaining balance and other holdings");
    r.warnings.push("a transfer the user approves here is final once submitted");
    return r;
  },

  // signData signs with the UNSHIELDED key: the signature itself is
  // linkable to the user's unshielded address (GROK-31, issue #114).
  signData(req) {
    const r = base("signData", req.origin);
    r.shares.push("a signature over the site's message");
    r.warnings.push(
      "the signature is made with your unshielded key and is linkable to your unshielded address",
    );
    r.keepsPrivate.push("the private key itself (only the signature leaves)");
    return r;
  },

  proveTransaction(req) {
    const r = base("proveTransaction", req.origin);
    r.shares.push("the resulting zero-knowledge proof and the transaction's public inputs");
    r.proves.push("the transaction's circuits hold, without revealing the witnesses");
    r.keepsPrivate.push("every witness value the proof was built from");
    return r;
  },

  submitTransaction(req) {
    const r = base("submitTransaction", req.origin);
    r.shares.push("the proved transaction, submitted to the network the wallet is set to");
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
    if (p.claim) r.proves.push(`the claim "${p.claim}" holds for your credential — yes/no only`);
    r.shares.push("the challenge that was answered (public once presented)");
    r.shares.push("which NightPass contract the credential belongs to (public)");
    r.keepsPrivate.push("the credential itself and every attribute behind the claim");
    r.keepsPrivate.push("your identity — the verifier learns the boolean, nothing else");
    if (!p.challenge || p.challengeFresh !== true) {
      r.warnings.push("no fresh challenge: a presentation without one can be replayed — reject");
    }
    if (p.originMatchesTab !== true) {
      r.warnings.push("the requesting origin does not match the active tab — reject");
    }
    return r;
  },
};

export const REVIEWED_METHODS = Object.keys(REVIEWERS);

function riskOf(review, req) {
  if (!TESTNETS.includes(String(req.network ?? "").toLowerCase())) return BLOCKED;
  if (!REVIEWERS[req.method]) return BLOCKED;
  if (review.warnings.some((w) => w.endsWith("— reject"))) return HIGH;
  if (review.method === "transferTransaction" || review.method === "signData") return HIGH;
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
  const reviewer = REVIEWERS[req.method];
  const review = reviewer
    ? reviewer(req)
    : { ...base(req.method, req.origin), warnings: [`unknown method "${req.method}" — not a DApp Connector ${CONNECTOR_VERSION} call Moonshroud reviews`] };
  if (req.origin == null) {
    review.warnings.push("no origin supplied: the connector carries none — only the browser can bind a request to its origin");
  }
  review.network = req.network ?? null;
  review.risk = riskOf(review, req);
  if (review.risk === BLOCKED && !TESTNETS.includes(String(req.network ?? "").toLowerCase())) {
    review.warnings.push(
      `network "${req.network ?? "(unset)"}" is not a labelled testnet (Preview / Preprod) — blocked`,
    );
  }
  review.defaultAction = "reject";
  return review;
}

export function formatReview(review) {
  const lines = [];
  lines.push(`Request: ${review.method} from ${review.origin ?? "(no origin)"} on ${review.network ?? "(no network)"}`);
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
