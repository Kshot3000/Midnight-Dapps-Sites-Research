import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/nightward/contract/index.js";
import { createRequest, isAnswered, requestKeyOf } from "./asker-request.mjs";
import { consentFor, createDonorCredential } from "./donor-credential.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// What a patient can agree to. The contract only sees the numbers.
export const TRAIN_AI = 1, STUDY = 2;
// A new yes counts for the night it is signed and the three after it.
const NIGHTS_AFTER = 3;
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
    if (!path) throw new Error("No live consent on the list.");
    return [privateState, path];
  },
});

// Browser counterpart of src/simulator.mjs: same compiled contract and
// the same role separation (each call carries only that role's secrets,
// and the patient's purpose and class travel as witnesses). Secrets are
// random and live only in this tab's memory. No proofs are generated
// and nothing leaves this tab.
export async function openSimulator() {
  const hospitalSecret = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    pureCircuits.issuerKey(hospitalSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let consent = null; // The patient's own copy, secret included.
  let request = null; // Kept by the visitor. The patient only receives a copy.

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

  const asHospital = () => ({ issuerSecret: hospitalSecret });
  const asPatient = (holder) => ({
    holderSecret: holder.secret,
    holderPurpose: holder.purpose,
    holderCriteriaClass: holder.criteriaClass,
  });
  const night = () => Number(ledger(state).epoch) + 1;

  // The patient's own software decides what it submits, so it can swap
  // the scope. The visitor's request does not change when it does.
  function answer(privateState, { purpose, criteriaClass }) {
    const payment = request.kind === "licence" ? [request.payment] : [];
    return apply(CIRCUITS[request.kind], privateState, request.askerId, purpose, criteriaClass, ...payment, request.nonce, consent.lastEpoch);
  }

  return {
    // The patient makes a secret and sends the hospital only a key made from it.
    async sign(scope) {
      const { secret, donorKey } = createDonorCredential();
      const next = { secret, donorKey, scope, purpose: BigInt(scope), criteriaClass: BigInt(scope), lastEpoch: ledger(state).epoch + BigInt(NIGHTS_AFTER) };
      next.commitment = consentFor(donorKey, next);
      await apply("grant", asHospital(), next.commitment, next.lastEpoch);
      consent = next;
    },
    async knock(kind, scope) {
      request = await createRequest(ASKER, kind, { purpose: scope, criteriaClass: scope, payment: LICENCE_PAYMENT });
    },
    answer() {
      return answer(asPatient(consent), request);
    },
    // Answers about what the patient did agree to, whatever was asked.
    answerOwnScope() {
      return answer(asPatient(consent), consent);
    },
    // The patient's place on the list now. It no longer fits once the list changes.
    place() {
      return ledger(state).activeConsents.findPathForLeaf(pureCircuits.consentLeaf(consent.commitment, consent.lastEpoch));
    },
    answerFrom(path) {
      return answer({ ...asPatient(consent), path }, request);
    },
    // The hospital holds the key, the choice and the real place on the
    // list, but never the secret. It sends the key in its place.
    hospitalAnswers() {
      return answer({ ...asPatient({ ...consent, secret: consent.donorKey }), path: this.place() }, request);
    },
    hospitalGrantsAgain() {
      return apply("grant", asHospital(), consent.commitment, consent.lastEpoch);
    },
    // Only the patient's own secret is used here, never the hospital's.
    takeBack() {
      return apply("withdraw", asPatient(consent));
    },
    nextNight() {
      request = null;
      return apply("advanceEpoch", asHospital());
    },
    snapshot() {
      const publicState = ledger(state);
      return {
        night: night(),
        consent: consent && {
          scope: consent.scope,
          lastNight: Number(consent.lastEpoch) + 1,
          live: publicState.consents.lookup(consent.commitment).active && publicState.epoch <= consent.lastEpoch,
          mark: shortHex(consent.commitment),
        },
        request: request && {
          key: shortHex(requestKeyOf(request)),
          kind: request.kind,
          scope: Number(request.purpose),
          answered: isAnswered(publicState, request),
        },
        counts: { checks: Number(publicState.presentationCount), audits: Number(publicState.auditCount), licences: Number(publicState.licenceCount) },
      };
    },
  };
}
