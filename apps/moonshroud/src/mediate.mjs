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

import { reviewRequest } from "./review.mjs";

// A simulated wallet stub. `calls` records every forwarded request in
// order; each method answers with a canned simulated result. Nothing
// here signs, proves, submits, or touches a network.
export function createSimulatedWallet() {
  const calls = [];
  return {
    calls,
    async handle(req) {
      calls.push({ method: req.method, origin: req.origin ?? null, network: req.network ?? null });
      return { simulated: true, method: req.method, result: `simulated ${req.method} result — nothing was signed, proved, or submitted` };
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
//   log — in-memory record of every mediated request, in order.
export function createMediator({ wallet, decide } = {}) {
  if (!wallet || typeof wallet.handle !== "function") {
    throw new Error("createMediator requires a wallet with a handle(req) method");
  }
  const log = [];
  return {
    log,
    async request(req) {
      const review = reviewRequest(req);
      const entry = {
        method: review.method,
        origin: review.origin,
        network: review.network,
        risk: review.risk,
        decision: null,
        forwarded: false,
      };
      if (review.risk === "blocked") {
        entry.decision = "blocked";
        log.push(entry);
        return { outcome: "blocked", review };
      }
      const decision = typeof decide === "function" ? await decide(review, req) : "reject";
      entry.decision = decision === "approve" ? "approve" : "reject";
      if (entry.decision !== "approve") {
        log.push(entry);
        return { outcome: "rejected", review };
      }
      const result = await wallet.handle(req);
      entry.forwarded = true;
      log.push(entry);
      return { outcome: "forwarded", review, result };
    },
  };
}
