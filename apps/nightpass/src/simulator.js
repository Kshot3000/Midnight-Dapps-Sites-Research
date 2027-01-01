import { createCircuitContext, createConstructorContext, dummyContractAddress } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits } from "../managed/nightpass/contract/index.js";
import { createRequest, isAnswered, verifierIdFor } from "./verifier-request.mjs";

const coinPublicKey = "00".repeat(32); // Fixed simulator context, with no wallet involved.
const hex32 = /^[0-9a-f]{64}$/i;

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(value) {
  if (!hex32.test(value)) throw new Error("Enter exactly 64 hexadecimal characters.");
  return Uint8Array.from(value.match(/../g), (byte) => Number.parseInt(byte, 16));
}

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

const contract = new Contract({
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    // A cheat can bring a path it kept from before. The contract has to catch it.
    const path = privateState.keptPath ?? publicState.activeCredentials.findPathForLeaf(leaf);
    if (!path) throw new Error("This simulated passport is unregistered or revoked. Ask the issuer to register your commitment.");
    return [privateState, path];
  },
});

export async function openSimulator() {
  const issuerSecret = randomBytes();
  const address = dummyContractAddress();
  const deployment = await contract.initialState(
    createConstructorContext({}, coinPublicKey),
    pureCircuits.issuerKey(issuerSecret),
  );
  let state = deployment.currentContractState.data;
  let holderSecret;
  let holderCommitment;
  let holderExpiry; // The expiry the issuer granted this session's holder, learned at registration.
  let currentRequest; // Kept by the verifying site; only its challenge is handed over.
  let pending = false;

  async function call(circuit, args, privateState) {
    if (pending) throw new Error("Wait for the current circuit call to finish.");
    pending = true;
    try {
      const context = createCircuitContext({
        circuitId: circuit,
        contractAddress: address,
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

  return {
    createPass() {
      holderSecret = randomBytes();
      holderCommitment = toHex(pureCircuits.credentialCommitment(holderSecret));
      holderExpiry = undefined;
      return holderCommitment;
    },
    async register(commitment, expiresAtEpoch) {
      await call("issue", [fromHex(commitment), BigInt(expiresAtEpoch)], { issuerSecret });
      if (holderCommitment && commitment.toLowerCase() === holderCommitment) {
        holderExpiry = BigInt(expiresAtEpoch);
      }
    },
    revoke(commitment) {
      return call("revoke", [fromHex(commitment)], { issuerSecret });
    },
    advanceEpoch() {
      return call("advanceEpoch", [], { issuerSecret });
    },
    async issueChallenge(site) {
      currentRequest = await createRequest(site);
      return toHex(currentRequest.challenge);
    },
    // site is the address the holder is really on, whoever wrote the challenge.
    // cheat: { expiry, keptPath }, for trying a changed date or a pass that no longer works.
    async present(challenge, site, { expiry = holderExpiry, keptPath } = {}) {
      if (!holderSecret) throw new Error("Create a simulated passport before presenting.");
      const normalized = challenge.toLowerCase();
      if (!currentRequest || normalized !== toHex(currentRequest.challenge)) {
        throw new Error("Use the verifier’s current simulated challenge.");
      }
      if (holderExpiry === undefined) {
        throw new Error("This simulated passport is unregistered or revoked. Ask the issuer to register your commitment.");
      }
      await call("present", [fromHex(normalized), expiry, await verifierIdFor(site)], { holderSecret, keptPath });
    },
    /** The way from this pass up to the root, as its owner could keep it. */
    path() {
      return ledger(state).activeCredentials.findPathForLeaf(pureCircuits.credentialLeaf(fromHex(holderCommitment), holderExpiry));
    },
    /** Someone who is not the issuer prints a pass. */
    forge(commitment, expiresAtEpoch) {
      return call("issue", [fromHex(commitment), BigInt(expiresAtEpoch)], { issuerSecret: randomBytes() });
    },
    /** What an answer to this challenge is recorded under, for one site. */
    async answerFor(challenge, site) {
      return toHex(pureCircuits.requestKey(await verifierIdFor(site), fromHex(challenge)));
    },
    checkChallenge() {
      if (!currentRequest) throw new Error("Issue a simulated challenge before checking it.");
      return isAnswered(ledger(state), currentRequest);
    },
    snapshot() {
      const publicState = ledger(state);
      let active = 0;
      for (const [, record] of publicState.credentials) {
        if (record.active) active += 1;
      }
      return {
        issued: Number(publicState.issuedCount),
        active,
        accepted: Number(publicState.acceptedChallenges.size()),
        epoch: Number(publicState.epoch),
      };
    },
  };
}
