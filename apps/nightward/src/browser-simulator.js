import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/nightward/contract/index.js";
import { createRequest, isAnswered, requestKeyOf } from "./asker-request.mjs";
import { consentFor, createDonorCredential } from "./donor-credential.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the three role panels can share one widget:
// Alice consented to purpose 1 ("AI training") / class 1 ("cohort A")
// and Bob to purpose 2 ("clinical research") / class 2 ("cohort B").
// Consent is valid through epoch 3 so the issuer's Advance epoch
// control can walk a session past expiry.
const WINDOW_END = 3n;
const LICENCE_PAYMENT = 250n;
const ASKER = "https://research.example"; // Reserved name, not a real site.
const CIRCUITS = { criteria: "presentCriteria", licence: "licence", audit: "presentAudit" };

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

function shortHex(bytes) {
  return Array.from(bytes.slice(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("") + "…";
}

const contract = new Contract({
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderPurpose: ({ privateState }) => [privateState, privateState.holderPurpose],
  holderCriteriaClass: ({ privateState }) => [privateState, privateState.holderCriteriaClass],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeConsents.findPathForLeaf(leaf);
    if (!path) throw new Error("This donor has no active consent. Grant one in the Issuer panel, unless it was revoked or withdrawn.");
    return [privateState, path];
  },
});

// Browser counterpart of src/simulator.mjs: same compiled contract and
// the same role separation (each call carries only that role's secrets,
// and the holder's purpose and criteria class travel as witnesses). Two demo donors are fixed for the session — Alice
// (purpose 1 / class 1) and Bob (purpose 2 / class 2) — with random
// secrets per session. The secrets and scope witnesses live only in
// this tab's memory; the simulated ledger holds commitments, status
// records, licences and accepted request keys. No proofs are generated
// and nothing leaves this tab.
export async function openSimulator() {
  const issuerSecret = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    pureCircuits.issuerKey(issuerSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let request = null; // Kept by the buyer or auditor. The donor only receives a copy.

  const holders = {
    alice: { ...createDonorCredential(), purpose: 1n, criteriaClass: 1n },
    bob: { ...createDonorCredential(), purpose: 2n, criteriaClass: 2n },
  };
  // All the issuer ever holds about a donor: their key and the agreed scope.
  const issuerFile = Object.fromEntries(Object.entries(holders).map(
    ([name, { donorKey, purpose, criteriaClass }]) => [name, { donorKey, purpose, criteriaClass }],
  ));
  const commitments = {
    alice: consentFor(issuerFile.alice.donorKey, issuerFile.alice),
    bob: consentFor(issuerFile.bob.donorKey, issuerFile.bob),
  };

  async function apply(circuit, privateState, ...args) {
    if (pending) throw new Error("Wait for the current simulated circuit call.");
    pending = true;
    try {
      const context = createCircuitContext({
        circuitId: circuit,
        contractAddress: dummyContractAddress(),
        coinPublicKeyOrZswapState: coinPublicKey,
        contractState: state,
        privateState,
      });
      const result = await contract.impureCircuits[circuit](context, ...args);
      state = result.context.callContext.currentQueryContext.state;
    } finally {
      pending = false;
    }
  }

  const asIssuer = () => ({ issuerSecret });
  const asHolder = (holder) => ({
    holderSecret: holder.secret,
    holderPurpose: holder.purpose,
    holderCriteriaClass: holder.criteriaClass,
  });

  // A donor's own software decides what it submits, so it can swap the
  // scope. The asker's request does not change when it does.
  function answer(privateState, { purpose, criteriaClass }) {
    const payment = request.kind === "licence" ? [request.payment] : [];
    return apply(CIRCUITS[request.kind], privateState, request.askerId, purpose, criteriaClass, ...payment, request.nonce, WINDOW_END);
  }

  function requireRequest() {
    if (!request) throw new Error("Nobody has asked yet. Open the Buyer–Auditor panel and choose New request.");
  }

  return {
    windowEnd: Number(WINDOW_END),
    asker: ASKER,
    grant(name) {
      return apply("grant", asIssuer(), commitments[name], WINDOW_END);
    },
    revoke(name) {
      return apply("revoke", asIssuer(), commitments[name]);
    },
    // The issuer tries to answer as Alice with everything it holds: her
    // key in place of her secret, her scope, and her real place in the
    // tree. The contract must refuse, so an accepted answer is an error.
    async answerAsAliceFromIssuer() {
      requireRequest();
      const { donorKey, purpose, criteriaClass } = issuerFile.alice;
      const path = ledger(state).activeConsents.findPathForLeaf(pureCircuits.consentLeaf(commitments.alice, WINDOW_END));
      if (!path) throw new Error("Alice has no active consent to misuse. Grant it first.");
      if (request.purpose !== purpose) throw new Error("This request is not about Alice's scope. Make one for AI training with cohort A.");
      try {
        await answer({ ...asHolder({ secret: donorKey, purpose, criteriaClass }), path }, request);
      } catch (error) {
        if (error.message.includes("Path does not match the consent")) return;
        throw error;
      }
      throw new Error("The contract accepted an answer made without Alice's secret.");
    },
    advanceEpoch() {
      return apply("advanceEpoch", asIssuer());
    },
    async newRequest(kind, scope) {
      request = await createRequest(ASKER, kind, { purpose: scope, criteriaClass: scope, payment: LICENCE_PAYMENT });
    },
    async present(name) {
      requireRequest();
      await answer(asHolder(holders[name]), request);
    },
    // The donor whose consent does not cover the request answers about
    // the scope their own consent does cover. Returns who tried it.
    async presentOwnScope() {
      requireRequest();
      const name = holders.alice.purpose === request.purpose ? "bob" : "alice";
      await answer(asHolder(holders[name]), holders[name]);
      return name;
    },
    // Only the donor's own secrets are used here, never the issuer's.
    withdraw(name) {
      return apply("withdraw", asHolder(holders[name]));
    },
    snapshot() {
      const publicState = ledger(state);
      const status = (name) => {
        try {
          return publicState.consents.lookup(commitments[name]).active ? "Active" : "Ended";
        } catch {
          return "Not granted";
        }
      };
      return {
        granted: Number(publicState.grantedCount),
        presentations: Number(publicState.presentationCount),
        audits: Number(publicState.auditCount),
        licences: Number(publicState.licenceCount),
        epoch: Number(publicState.epoch),
        aliceKey: shortHex(issuerFile.alice.donorKey),
        bobKey: shortHex(issuerFile.bob.donorKey),
        alice: status("alice"),
        bob: status("bob"),
        request: request && {
          key: shortHex(requestKeyOf(request)),
          kind: request.kind,
          scope: Number(request.purpose),
          payment: Number(request.payment ?? 0n),
          answered: isAnswered(publicState, request),
        },
      };
    },
  };
}
