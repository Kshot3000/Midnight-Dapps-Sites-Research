import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/eligibility/contract/index.js";
import { createRequest, isAnswered, requestKeyOf } from "./site-request.mjs";
import { createHolderCredential, credentialFor } from "./holder-credential.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.

// Fixed simulated setup so the three role panels can share one widget:
// a made-up relying site picks its own minimum for each request, and
// credentials are valid through epoch 3 so the issuer's Advance epoch
// control can walk a session past expiry.
const SITE = "https://shop.example";
const EXPIRES_AT_EPOCH = 3n;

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
  holderAttribute: ({ privateState }) => [privateState, privateState.holderAttribute],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const path = privateState.path ?? publicState.activeCredentials.findPathForLeaf(leaf);
    if (!path) throw new Error("No active credential path available");
    return [privateState, path];
  },
});

// Browser counterpart of src/simulator.mjs: same compiled contract and the
// same role separation (each call carries only that role's secrets, and the
// holder's attribute travels as a witness, never as an argument). Two demo
// holders are fixed for the session — Alice (attested attribute 30, above
// every minimum on offer) and Bob (attested 19, below most) — with random
// secrets per session. The attributes live only in this tab's memory; the
// simulated ledger holds commitments, status records and accepted
// request keys. No proofs are generated and nothing leaves this tab.
export async function openSimulator() {
  const issuerSecret = randomBytes();
  const deployed = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    pureCircuits.issuerKey(issuerSecret),
  );
  let state = deployed.currentContractState.data;
  let pending = false;
  let request = null; // Kept by the relying site. The holder only receives a copy.

  const holders = {
    alice: { ...createHolderCredential(), attribute: 30n },
    bob: { ...createHolderCredential(), attribute: 19n },
  };
  // All the issuer ever holds about a holder: their key and the attribute.
  const issuerFile = Object.fromEntries(Object.entries(holders).map(
    ([name, { holderKey, attribute }]) => [name, { holderKey, attribute }],
  ));
  const commitments = {
    alice: credentialFor(issuerFile.alice.holderKey, issuerFile.alice.attribute),
    bob: credentialFor(issuerFile.bob.holderKey, issuerFile.bob.attribute),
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
  const asHolder = (holder) => ({ holderSecret: holder.secret, holderAttribute: holder.attribute });

  function requireRequest() {
    if (!request) throw new Error("The relying site has not made a request yet. Open the Relying site panel and choose New request.");
  }

  return {
    site: SITE,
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
    // in place of her secret, her attribute, and her real place in the tree.
    // The contract must refuse, so an accepted answer is an error.
    async answerAsAliceFromIssuer() {
      requireRequest();
      const { holderKey, attribute } = issuerFile.alice;
      const path = ledger(state).activeCredentials.findPathForLeaf(pureCircuits.credentialLeaf(commitments.alice, EXPIRES_AT_EPOCH));
      if (!path) throw new Error("Alice has no active credential to misuse. Issue it first.");
      try {
        await apply("presentEligibility", { ...asHolder({ secret: holderKey, attribute }), path }, request.siteId, request.threshold, request.nonce, EXPIRES_AT_EPOCH);
      } catch (error) {
        if (error.message.includes("Path does not match the credential")) return;
        throw error;
      }
      throw new Error("The contract accepted an answer made without Alice's secret.");
    },
    async newRequest(minimum) {
      request = await createRequest(SITE, minimum);
    },
    // A holder's own software decides what it submits, so it can swap the
    // minimum. The site's request does not change when it does.
    present(name, minimum) {
      requireRequest();
      const threshold = minimum === undefined ? request.threshold : BigInt(minimum);
      return apply("presentEligibility", asHolder(holders[name]), request.siteId, threshold, request.nonce, EXPIRES_AT_EPOCH);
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
          minimum: Number(request.threshold),
          answered: isAnswered(publicState, request),
        },
      };
    },
  };
}
