import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/payroll/contract/index.js";
import { createRequest, isAnswered, requestKeyOf } from "./verifier-request.mjs";
import { createHolderCredential, credentialFor } from "./holder-credential.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup for the cheats: a made-up verifier asks either
// "attested salary >= 50000" or "attested tenure >= 24 months", and
// credentials are valid through epoch 3 so a session can walk past expiry.
// Visitors set their own facts and minimums with hire() and ask().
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
    alice: { ...createHolderCredential(), salary: 85000n, tenureMonths: 30n },
    bob: { ...createHolderCredential(), salary: 42000n, tenureMonths: 8n },
  };
  // All the issuer ever holds about a holder: their key and the two facts.
  const issuerFile = Object.fromEntries(Object.entries(holders).map(
    ([name, { holderKey, salary, tenureMonths }]) => [name, { holderKey, salary, tenureMonths }],
  ));
  const commitments = {
    alice: credentialFor(issuerFile.alice.holderKey, issuerFile.alice),
    bob: credentialFor(issuerFile.bob.holderKey, issuerFile.bob),
  };
  const pathOf = (name) => ledger(state).activeCredentials.findPathForLeaf(pureCircuits.credentialLeaf(commitments[name], EXPIRES_AT_EPOCH));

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
    // The issuer tries to answer as Alice with everything it holds: her key
    // in place of her secret, her salary and tenure, and her real place in
    // the tree. The contract must refuse, so an accepted answer is an error.
    async answerAsAliceFromIssuer() {
      requireRequest();
      const { holderKey, salary, tenureMonths } = issuerFile.alice;
      const path = ledger(state).activeCredentials.findPathForLeaf(pureCircuits.credentialLeaf(commitments.alice, EXPIRES_AT_EPOCH));
      if (!path) throw new Error("Alice has no active credential to misuse. Issue it first.");
      try {
        await apply(QUESTIONS[request.fact].circuit, { ...asHolder({ secret: holderKey, salary, tenureMonths }), path },
          request.verifierId, request.threshold, request.nonce, EXPIRES_AT_EPOCH);
      } catch (error) {
        if (error.message.includes("Path does not match the credential")) return;
        throw error;
      }
      throw new Error("The contract accepted an answer made without Alice's secret.");
    },
    /** Puts one more person on the payroll, with facts of their own, and issues their credential. */
    async hire(name, { salary, tenureMonths }) {
      holders[name] = { ...createHolderCredential(), salary: BigInt(salary), tenureMonths: BigInt(tenureMonths) };
      const { holderKey } = holders[name];
      issuerFile[name] = { holderKey, salary: holders[name].salary, tenureMonths: holders[name].tenureMonths };
      commitments[name] = credentialFor(holderKey, issuerFile[name]);
      await apply("issue", asIssuer(), commitments[name], EXPIRES_AT_EPOCH);
    },
    async newRequest(fact) {
      request = await createRequest(VERIFIER, fact, QUESTIONS[fact].minimum);
    },
    async ask(fact, minimum) {
      request = await createRequest(VERIFIER, fact, minimum);
    },
    // Cheats, each with a real place in the tree, so only the contract can stop them.
    async presentRaise(name, salary) {
      requireRequest();
      await apply("presentCompensation", { ...asHolder({ ...holders[name], salary: BigInt(salary) }), path: pathOf(name) },
        request.verifierId, request.threshold, request.nonce, EXPIRES_AT_EPOCH);
    },
    async presentAfterLeaving(name) {
      requireRequest();
      const path = pathOf(name);
      await apply("revoke", asIssuer(), commitments[name]);
      await apply("presentCompensation", { ...asHolder(holders[name]), path }, request.verifierId, request.threshold, request.nonce, EXPIRES_AT_EPOCH);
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
        aliceKey: shortHex(issuerFile.alice.holderKey),
        bobKey: shortHex(issuerFile.bob.holderKey),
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
