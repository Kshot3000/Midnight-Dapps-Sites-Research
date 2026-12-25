import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/payroll/contract/index.js";
import { createRequest, isAnswered, requestKeyOf } from "./verifier-request.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the three role panels can share one flow: a
// made-up verifier asks either "attested salary >= 50000" or "attested
// tenure >= 24 months", and credentials are valid through epoch 3 so the
// issuer's Advance epoch control can walk a session past expiry.
const VERIFIER = "https://lender.example";
const MIN_SALARY = 50000n;
const MIN_TENURE_MONTHS = 24n;
const EXPIRES_AT_EPOCH = 3n;

// "easier" is a lower minimum that Bob does meet, for the cheating button.
const QUESTIONS = {
  salary: { circuit: "presentCompensation", minimum: MIN_SALARY, easier: 40000n },
  tenure: { circuit: "presentTenure", minimum: MIN_TENURE_MONTHS, easier: 6n },
};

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
  holderSalary: ({ privateState }) => [privateState, privateState.holderSalary],
  holderTenureMonths: ({ privateState }) => [privateState, privateState.holderTenureMonths],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeCredentials.findPathForLeaf(leaf);
    if (!path) throw new Error("No active credential path available");
    return [privateState, path];
  },
});

// Browser counterpart of src/simulator.mjs: same compiled contract and the
// same role separation (each call carries only that role's secrets, and the
// holder's salary and tenure travel as witnesses, never as arguments). Two
// demo holders are fixed for the session — Alice (attested salary 85000,
// tenure 30 months; meets both questions) and Bob (attested salary
// 42000, tenure 8 months; meets neither) — with random secrets per session.
// The facts live only in this tab's memory; the simulated ledger holds
// commitments, status records and accepted request keys. No proofs are
// generated and nothing leaves this tab.
export async function openSimulator() {
  const issuerSecret = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    pureCircuits.issuerKey(issuerSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let request = null; // Kept by the verifier. The holder only receives a copy.

  const holders = {
    alice: { secret: randomBytes(), salary: 85000n, tenureMonths: 30n },
    bob: { secret: randomBytes(), salary: 42000n, tenureMonths: 8n },
  };
  const commitments = {
    alice: pureCircuits.credentialCommitment(holders.alice.secret, holders.alice.salary, holders.alice.tenureMonths),
    bob: pureCircuits.credentialCommitment(holders.bob.secret, holders.bob.salary, holders.bob.tenureMonths),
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
    holderSalary: holder.salary,
    holderTenureMonths: holder.tenureMonths,
  });

  // A holder's own software decides what it submits, so it can swap the
  // question. The verifier's request does not change when it does.
  function answer(name, fact, threshold) {
    return apply(QUESTIONS[fact].circuit, asHolder(holders[name]), request.verifierId, threshold, request.nonce, EXPIRES_AT_EPOCH);
  }

  function requireRequest() {
    if (!request) throw new Error("The verifier has not made a request yet. Open the Verifier panel and choose New request.");
  }

  return {
    verifier: VERIFIER,
    expiresAtEpoch: Number(EXPIRES_AT_EPOCH),
    issue(name) {
      return apply("issue", asIssuer(), commitments[name], EXPIRES_AT_EPOCH);
    },
    revoke(name) {
      return apply("revoke", asIssuer(), commitments[name]);
    },
    advanceEpoch() {
      return apply("advanceEpoch", asIssuer());
    },
    async newRequest(fact) {
      request = await createRequest(VERIFIER, fact, QUESTIONS[fact].minimum);
    },
    async present(name) {
      requireRequest();
      await answer(name, request.fact, request.threshold);
    },
    async presentLowerMinimum(name) {
      requireRequest();
      await answer(name, request.fact, QUESTIONS[request.fact].easier);
    },
    async presentOtherFact(name) {
      requireRequest();
      await answer(name, request.fact === "salary" ? "tenure" : "salary", 1n);
    },
    snapshot() {
      const publicState = ledger(state);
      const status = (name) => {
        try {
          return publicState.credentials.lookup(commitments[name]).active ? "Active" : "Revoked";
        } catch {
          return "Not issued";
        }
      };
      return {
        issued: Number(publicState.issuedCount),
        accepted: Number(publicState.acceptedCount),
        epoch: Number(publicState.epoch),
        alice: status("alice"),
        bob: status("bob"),
        request: request && {
          key: shortHex(requestKeyOf(request)),
          fact: request.fact,
          minimum: Number(request.threshold),
          answered: isAnswered(publicState, request),
        },
      };
    },
  };
}
