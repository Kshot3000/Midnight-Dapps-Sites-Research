// Moonshroud simulated request mediation (CLAUDE-SHROUD-4, slice 4).
//
// Slices 1–3 review requests and render the review. This slice models
// the step after the review: a mediation layer that sits between a
// simulated site and a simulated wallet stub. Every request the site
// makes is reviewed by the slice-1 core FIRST; only an explicit user
// approval forwards it to the wallet stub, and a blocked review is
// never forwarded — not even if the decision callback approves it.
//
// This is a SIMULATOR. There is no real site, no real wallet, no
// interception of `window.midnight` or of any real request, and no
// network. The wallet stub records what it receives and answers with
// canned simulated results, so tests can prove what did and did not
// reach the wallet side. Real request mediation remains a later,
// separately-claimed build (see the README's honesty boundary: part of
// the connector surface it would need is invented today).

import { reviewRequest, methodLabel as reviewMethodLabel, normalizeOrigin } from "./review.mjs";

// Freeze an entry all the way down (CLAUDE-SHROUD-114): slice 10
// froze each log entry itself, but a freeze is shallow — an entry's
// network is recorded as the reviewed value itself, so a request
// with a non-string network (["preview"], blocked) left a nested
// array any holder of the log could push into, rewriting the
// mediator's own record of the network that was judged (probe on
// main bc4ce52: log[0].network.push("mainnet") landed in the
// mediator's next log read). Every value inside an entry is
// frozen before the entry is; a cycle in a cloned value is
// frozen once, not chased forever.
function freezeDeep(value, seen = new Set()) {
  if (value === null || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  for (const key of Object.keys(value)) freezeDeep(value[key], seen);
  return Object.freeze(value);
}

// Snapshot a value before recording it (CLAUDE-SHROUD-118): the
// wallet stub's recorded call and the mediator's log entry each
// held a network value by reference and then froze it in place —
// on the stub's direct path that froze the CALLER's own request
// object (probe on main 051e0a5: a direct handle() left the
// caller's ["preview"] array frozen, and the recorded call WAS
// that array), and the log entry shared the returned review's
// network, so logging froze the review the caller was handed
// and a rewrite of that review would have been a rewrite of
// the log's field had it not been frozen. Slice 117 snapshotted
// the network into the review; the records made FROM it now
// snapshot it the same way — a deep copy, cycles copied as
// cycles pointing at the copy, non-objects carried as
// themselves, since only objects can be mutated (or frozen)
// in place. The freeze then lands on the record's own copy.
function snapshotValue(value, seen = new Map()) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  const copy = Array.isArray(value) ? [] : {};
  seen.set(value, copy);
  for (const key of Object.keys(value)) copy[key] = snapshotValue(value[key], seen);
  return copy;
}

// A simulated wallet stub. `calls` records every forwarded request in
// order; each method answers with a canned simulated result. Nothing
// here signs, proves, submits, or touches a network.
export function createSimulatedWallet() {
  const calls = [];
  return {
    // The recorded calls are read-only from outside (CLAUDE-SHROUD-115):
    // slice 10 made the mediator's log a frozen copy of frozen entries,
    // but the stub handed out its live calls array itself — any holder
    // could push a forged call into it or rewrite a recorded call's
    // method, falsifying the very record tests and surfaces read to
    // prove what did and did not reach the wallet side (probe on main
    // e220f4b: a pushed makeTransfer call and a connect call rewritten
    // to signData both landed in the stub's next calls read). Callers
    // get a frozen copy of frozen entries, the mediator-log rule, and
    // each recorded call is frozen deep at record time — on a
    // snapshot of the request (CLAUDE-SHROUD-118), so the caller's
    // own object is never the one frozen, on any path.
    get calls() {
      return Object.freeze(calls.slice());
    },
    async handle(req) {
      // The stub handles only a request it can name
      // (CLAUDE-SHROUD-124): handle() read req.method blindly —
      // a null or undefined request died on a raw TypeError, and
      // a string, number or array "request" (or an object whose
      // method is missing, blank or not a string) was recorded
      // as a call with NO method and answered "simulated
      // undefined result". The calls list is the record surfaces
      // read to prove what did and did not reach the wallet
      // side; a call that names nothing falsifies it. A request
      // is an object carrying a non-blank string method — the
      // review core's own rule for what counts as a method
      // (slices 94/100) — and anything else is refused with the
      // stub's own error before anything is recorded. Through
      // the mediator this changes nothing: reviewRequest has
      // already refused a methodless request before forwarding.
      if (
        req === null ||
        typeof req !== "object" ||
        Array.isArray(req) ||
        typeof req.method !== "string" ||
        req.method.trim().length === 0
      ) {
        throw new Error("the simulated wallet can only handle a request object with a method name");
      }
      // The recorded call is a snapshot (CLAUDE-SHROUD-118): the
      // caller's own values are never the ones frozen here.
      // The method recorded and answered is the method that was
      // judged (CLAUDE-SHROUD-126): the check above counts a
      // method by its trimmed value, but the record and the
      // canned answer carried the raw string, so a " connect "
      // request left a call naming " connect " — padding
      // included — and a "simulated  connect  result" answer:
      // the slice-97 defect (judged trimmed, recorded raw) in
      // the wallet's own record. The calls list is the record
      // surfaces read to prove what reached the wallet side;
      // the name it records is the trimmed one that counted.
      const method = req.method.trim();
      // The origin recorded is the origin that counted
      // (CLAUDE-SHROUD-127): slice 126 normalised the method the
      // same way, but the recorded call still carried the RAW
      // origin — the review core counts an origin only as a
      // non-blank string and judges its trimmed value
      // (normalizeOrigin, slice 97), yet a direct handle()
      // recorded " https://a.example " with its padding, a blank
      // origin as "   " instead of no origin, and a non-string
      // origin as itself, so the stub's record named an origin
      // that is not the one the review judged and disagreed with
      // the mediation log's normalised origin for the same
      // request. The record now carries normalizeOrigin's value:
      // the trimmed string that counted, or null for no origin.
      calls.push(freezeDeep(snapshotValue({ method, origin: normalizeOrigin(req.origin), network: req.network ?? null })));
      return { simulated: true, method, result: `simulated ${method} result — nothing was signed, proved, or submitted` };
    },
  };
}

// Create a mediator around a wallet (the stub above, in this slice).
//
//   decide(review, req) — the user's decision, called only for
//     non-blocked reviews. Return "approve" to forward; anything else
//     (including no callback at all) rejects. Approval is the user's
//     act, never the mediator's: the review's default action stays
//     reject, and a missing decider rejects everything.
//
// Returns { request, log }:
//   request(req) → { outcome, review, result? }
//     outcome "blocked"   — risk blocked; wallet never saw the request
//     outcome "rejected"  — user (or default) declined; wallet untouched
//     outcome "forwarded" — user approved; the stub's result is returned
//   log — in-memory record of every mediated request, in order;
//     read-only from outside (a frozen copy of frozen entries).
export function createMediator({ wallet, decide } = {}) {
  if (!wallet || typeof wallet.handle !== "function") {
    throw new Error("createMediator requires a wallet with a handle(req) method");
  }
  const entries = [];
  return {
    // The log is read-only from outside (CLAUDE-SHROUD-10, GROK-58 F7):
    // callers get a frozen copy of frozen entries, so no holder can
    // append to or rewrite the mediator's own record. The entries
    // are frozen DEEP (CLAUDE-SHROUD-114): a shallow freeze left a
    // nested network value writable from outside.
    get log() {
      return Object.freeze(entries.slice());
    },
    async request(req) {
      // Snapshot the request at review time (CLAUDE-SHROUD-10, GROK-58
      // F2): the review, the decider and the wallet each work on copies
      // of the snapshot, never on the caller's live object, so a
      // mutation during the decider's await cannot change what was
      // reviewed or what gets forwarded.
      let reviewed;
      let review;
      try {
        reviewed = structuredClone(req);
        review = reviewRequest(reviewed);
      } catch (err) {
        // A request that fails before review still leaves a log entry
        // (CLAUDE-SHROUD-16, GROK-61 F2): the log records every request,
        // including ones that cannot be cloned or reviewed at all.
        // The method label is read defensively (CLAUDE-SHROUD-24,
        // GROK-65 F3): a request whose property access itself throws
        // must not throw again inside this catch and escape the entry.
        // It is named by the review core's rule (CLAUDE-SHROUD-101):
        // slice 24 read it with String() coercion, so a request that
        // failed before review with method ["connect"] — or an object
        // whose toString returns "connect" — was logged as a "connect"
        // request, indistinguishable in the mediator's own record from
        // a genuine connect that had errored (probe on main a5c4f84).
        // A non-string method is named by its JSON shape; a missing
        // method keeps the "(none)" label.
        let methodLabel = "(unreadable)";
        try {
          methodLabel = req?.method == null ? "(none)" : reviewMethodLabel(req.method);
        } catch {
          // Keep "(unreadable)".
        }
        entries.push(freezeDeep({
          method: methodLabel,
          origin: null,
          network: null,
          risk: null,
          decision: "error",
          forwarded: false,
          error: String(err?.message ?? err),
        }));
        throw err;
      }
      const entry = {
        method: review.method,
        origin: review.origin,
        // A snapshot, not the returned review's own value
        // (CLAUDE-SHROUD-118): the log's freeze must land on the
        // log's copy, never on the review the caller is handed.
        network: snapshotValue(review.network),
        risk: review.risk,
        decision: null,
        forwarded: false,
      };
      const record = () => entries.push(freezeDeep({ ...entry }));
      if (review.risk === "blocked") {
        entry.decision = "blocked";
        record();
        return { outcome: "blocked", review };
      }
      let decision;
      try {
        // The decider works on a COPY of the review (CLAUDE-SHROUD-16,
        // GROK-61 F4): what it rewrites can never change the review the
        // caller gets back or the entry the log records.
        decision = typeof decide === "function" ? await decide(structuredClone(review), structuredClone(reviewed)) : "reject";
      } catch (err) {
        // A throwing decider still leaves a log entry (GROK-58 F3):
        // the log records every request, including failed ones.
        entry.decision = "error";
        entry.error = String(err?.message ?? err);
        record();
        throw err;
      }
      entry.decision = decision === "approve" ? "approve" : "reject";
      if (entry.decision !== "approve") {
        record();
        return { outcome: "rejected", review };
      }
      try {
        const result = await wallet.handle(structuredClone(reviewed));
        // Forwarded is claimed only once the wallet has handled
        // the request (CLAUDE-SHROUD-125): slice 4 set the flag
        // before the call, so a wallet whose handle() threw — it
        // handled nothing and recorded nothing — still left a log
        // entry claiming the request was forwarded, contradicting
        // the wallet's own record. The log and the wallet's calls
        // are the two records surfaces read to prove what reached
        // the wallet side; a refused request is logged with its
        // error and forwarded stays false. (Supersedes the
        // slice-86 error-entry pin, which expected forwarded: true
        // for a wallet error.)
        entry.forwarded = true;
        record();
        return { outcome: "forwarded", review, result };
      } catch (err) {
        entry.error = String(err?.message ?? err);
        record();
        throw err;
      }
    },
  };
}
