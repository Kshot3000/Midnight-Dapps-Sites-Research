import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  CompactTypeField,
  CompactTypeUnsignedInteger,
  CompactTypeVector,
  createCircuitContext,
  createConstructorContext,
  encodeContractAddress,
  encodeUserAddress,
  jubjubSchnorrSign,
  jubjubSchnorrVerifyingKey,
  persistentCommit,
  persistentHash,
  CompactTypeBytes,
  sampleContractAddress,
  sampleJubjubSchnorrSk,
  sampleUserAddress,
  transientHash,
} from "@midnight-ntwrk/compact-runtime";

// Runs the snippets whose promise depends on WHO calls them, or on a value
// staying hidden, against a simulated ledger: the intended use must work and
// the attack must fail. No proofs, wallet or network.
const appRoot = fileURLToPath(new URL("../", import.meta.url));
const compactc = process.env.COMPACTC ?? "compactc";
const coinPublicKey = "00".repeat(32);
const NOW = 1_800_000_000n;
const slugs = [
  "a1-basic-fields", "a4-round-counter", "c4-balance-guards", "d3-merkle-membership",
  "d8-signature-binding", "e2-allowlisted-participation", "e7-role-rotation", "e9-deadline-gating",
  "gap2-sealed-bid-fund", "gap3-multi-round-outbid", "gap4-timelock-escrow",
];
const modules = {};

const bytes = (n) => new Uint8Array(32).fill(n);
const label = (text) => { const b = new Uint8Array(32); b.set(new TextEncoder().encode(text)); return b; };
const bytes32 = new CompactTypeBytes(32);
const uint64 = new CompactTypeUnsignedInteger(2n ** 64n - 1n, 8);
const address = () => ({ bytes: encodeUserAddress(sampleUserAddress()) });

before(async () => {
  mkdirSync(join(appRoot, "managed"), { recursive: true });
  for (const slug of slugs) {
    const out = join(appRoot, "managed", slug);
    execFileSync(compactc, ["--skip-zk", join(appRoot, "snippets", `${slug}.compact`), out], { stdio: "pipe" });
    modules[slug] = await import(join(out, "contract", "index.js"));
  }
});

// Witness values are given per call, as separate wallets would supply them.
// A function is called each time the circuit reads that witness.
async function deploy(slug, witnessNames, secrets = {}, ...args) {
  const { Contract, ledger } = modules[slug];
  const witnesses = Object.fromEntries(witnessNames.map((name) => [name, (context, ...rest) => {
    const value = context.privateState[name];
    assert.notEqual(value, undefined, `${slug}: ${name} not supplied`);
    return [context.privateState, typeof value === "function" ? value(context.ledger, ...rest) : value];
  }]));
  const contract = new Contract(witnesses);
  const contractAddress = sampleContractAddress();
  const initial = await contract.initialState(createConstructorContext(secrets, coinPublicKey), ...args);
  let state = initial.currentContractState.data;
  return {
    address: contractAddress,
    ledger: () => ledger(state),
    async call(circuitId, privateState, { time = NOW } = {}, ...callArgs) {
      const context = createCircuitContext({
        circuitId, contractAddress, coinPublicKeyOrZswapState: coinPublicKey, contractState: state, privateState, time: Number(time),
      });
      const result = await contract.impureCircuits[circuitId](context, ...callArgs);
      state = result.context.callContext.currentQueryContext.state;
      return result.result;
    },
  };
}

// What an outsider can do with only public data: try amounts against the
// commitment with a salt built from public values. The old cores fell to this.
function guessAmount(commitment, publicParts) {
  const salt = persistentHash(new CompactTypeVector(publicParts.length, bytes32), publicParts);
  for (let amount = 0n; amount <= 1000n; amount += 1n) {
    if (Buffer.from(persistentCommit(uint64, amount, salt)).equals(Buffer.from(commitment))) return amount;
  }
  return null;
}

test("A1: a sum too large for its field fails instead of wrapping", async () => {
  const c = await deploy("a1-basic-fields", []);
  await c.call("add", {}, {}, 65535n, 0n);
  await assert.rejects(c.call("add", {}, {}, 65535n, 1n), /greater than 65535/);
  assert.equal(c.ledger().result, 65535n);
});

test("A4: the same person can advance round after round, and nobody else can", async () => {
  // The first authority key is the round-0 key, computed as the core does.
  const roundKey = (sk) => persistentHash(new CompactTypeVector(3, bytes32), [label("midnight:examples:lock:pk"), bytes(0), sk]);
  const c = await deploy("a4-round-counter", [], {}, roundKey(bytes(1)));
  const keys = new Set([Buffer.from(c.ledger().authority).toString("hex")]);
  for (let round = 1n; round <= 3n; round += 1n) {
    await assert.rejects(c.call("advance", {}, {}, bytes(2)), /Not this round's authority/);
    await c.call("advance", {}, {}, bytes(1));
    assert.equal(c.ledger().currentRound, round);
    keys.add(Buffer.from(c.ledger().authority).toString("hex"));
  }
  assert.equal(keys.size, 4, "every round has its own key");
});

test("C4: the sweep has no destination argument, so it can only pay the organizer", async () => {
  const organizer = address();
  const c = await deploy("c4-balance-guards", [], {}, organizer);
  assert.deepEqual(c.ledger().organizer, organizer);
  await c.call("addEntry", {}, {}, 5n);
  assert.equal(c.ledger().collected, 5n);
  await assert.rejects(c.call("sweepToOrganizer", {}, {}, address()), /argument/);
});

test("D3: membership needs the voter's secret, not just their public key", async () => {
  const { pureCircuits } = modules["d3-merkle-membership"];
  const key = pureCircuits.voterKey(bytes(1));
  const c = await deploy("d3-merkle-membership", ["voterPath", "voterSecret"]);
  await c.call("enrol", {}, {}, key);
  const voterPath = (state) => state.voters.findPathForLeaf(key);
  await c.call("proveMembership", { voterPath, voterSecret: bytes(1) });
  await assert.rejects(c.call("proveMembership", { voterPath, voterSecret: bytes(2) }), /Path is not for this voter/);
});

test("D8: a signature works only for its recipient and only for the signed tier", async () => {
  const { pureCircuits } = modules["d8-signature-binding"];
  const signer = sampleJubjubSchnorrSk();
  const c = await deploy("d8-signature-binding", ["adminSignature", "recipientSecret"], {}, jubjubSchnorrVerifyingKey(signer));
  const recipient = transientHash(bytes32, pureCircuits.recipientKey(bytes(1)));
  const adminSignature = jubjubSchnorrSign(new CompactTypeVector(2, CompactTypeField), [recipient, 2n], signer);
  await assert.rejects(c.call("requestLoan", { adminSignature, recipientSecret: bytes(2) }, {}, 2n), /Invalid attestation/);
  await assert.rejects(c.call("requestLoan", { adminSignature, recipientSecret: bytes(1) }, {}, 9n), /Invalid attestation/);
  await c.call("requestLoan", { adminSignature, recipientSecret: bytes(1) }, {}, 2n);
  assert.equal(c.ledger().approvedTier, 2n);
});

test("E2: only the admin enrols, only an enrolled voter acts, and only once", async () => {
  const { pureCircuits } = modules["e2-allowlisted-participation"];
  const c = await deploy("e2-allowlisted-participation", ["secretKey"], { secretKey: bytes(9) });
  const key = pureCircuits.voterKey(bytes(1));
  await assert.rejects(c.call("enrol", { secretKey: bytes(1) }, {}, key), /Only the admin/);
  await c.call("enrol", { secretKey: bytes(9) }, {}, key);
  await assert.rejects(c.call("act", { secretKey: bytes(2) }), /Not an enrolled voter/);
  await c.call("act", { secretKey: bytes(1) });
  await assert.rejects(c.call("act", { secretKey: bytes(1) }), /Already voted/);
});

test("E7: the deployer holds the role and can hand it over", async () => {
  const { pureCircuits } = modules["e7-role-rotation"];
  const c = await deploy("e7-role-rotation", ["getAdminSecret"], { getAdminSecret: bytes(1) });
  const next = pureCircuits.deriveAdminPublicKey(bytes(2));
  await assert.rejects(c.call("rotateAdmin", { getAdminSecret: bytes(2) }, {}, next), /Only admin/);
  await c.call("rotateAdmin", { getAdminSecret: bytes(1) }, {}, next);
  await assert.rejects(c.call("rotateAdmin", { getAdminSecret: bytes(1) }, {}, next), /Only admin/);
  await c.call("rotateAdmin", { getAdminSecret: bytes(2) }, {}, next);
});

test("E9: the deadline cannot be moved once it is set", async () => {
  const c = await deploy("e9-deadline-gating", []);
  await c.call("open", {}, {}, NOW + 100n);
  await assert.rejects(c.call("open", {}, {}, NOW + 999n), /Already open/);
  await assert.rejects(c.call("close", {}, {}), /Deadline not reached/);
  await c.call("close", {}, { time: NOW + 100n });
  assert.equal(c.ledger().done, true);
});

test("GAP-2: the auction runs to the reveal, one bid counts, and the hidden bid cannot be guessed", async () => {
  const org = { localSk: bytes(1), localSalt: bytes(7) };
  const bidder = { localSk: bytes(2) };
  const c = await deploy("gap2-sealed-bid-fund", ["localSk", "localSalt"], org, 10n, 100n, 5n, address());
  await assert.rejects(c.call("stake", bidder), /not the organizer/);
  await c.call("stake", org);
  await assert.rejects(c.call("revealReserve", org, {}, 100n), /No bid yet/);
  await c.call("placeBid", bidder, {}, 150n);
  await assert.rejects(c.call("placeBid", { localSk: bytes(3) }, {}, 200n), /already in/);
  const { bidCommit, bidderKey } = c.ledger();
  assert.equal(guessAmount(bidCommit, [label("gap2:salt:"), encodeContractAddress(c.address), bidderKey]), null);
  await c.call("revealReserve", org, {}, 100n);
  await assert.rejects(c.call("revealBid", bidder, {}, 151n), /does not match/);
  await c.call("revealBid", bidder, {}, 150n);
  assert.equal(c.ledger().revealedBid, 150n);
});

test("GAP-3: hidden bids cannot be guessed, and a lower bid cannot win", async () => {
  const c = await deploy("gap3-multi-round-outbid", ["localSk", "localSalt", "prevAmount", "prevSalt"], {}, 10n);
  const first = { localSk: bytes(1), localSalt: bytes(21) };
  await c.call("newBid", first, {}, 500n);
  const { highBidCommit, highBidder } = c.ledger();
  assert.equal(guessAmount(highBidCommit, [label("gap3:salt:"), highBidder]), null);

  const second = { localSk: bytes(2), localSalt: bytes(22), prevAmount: 500n, prevSalt: bytes(21) };
  await assert.rejects(c.call("newBid", second, {}, 500n), /does not beat/);
  // A cheater who answers the first read honestly and any later read with 0.
  let reads = 0;
  const twoFaced = { ...second, prevAmount: () => (reads++ === 0 ? 500n : 0n) };
  await assert.rejects(c.call("newBid", twoFaced, {}, 20n), /does not beat/);
  await c.call("newBid", second, {}, 600n);
  await assert.rejects(c.call("finalReveal", first, {}, 500n), /Not the high bidder/);
  await c.call("finalReveal", second, {}, 600n);
  assert.equal(c.ledger().revealedAmount, 600n);
});

test("GAP-4: only the sender disputes and only the arbiter splits the money", async () => {
  const { pureCircuits, Phase } = modules["gap4-timelock-escrow"];
  const [sender, arbiter, stranger] = [1, 2, 3].map((n) => ({ partySecret: bytes(n) }));
  const c = await deploy("gap4-timelock-escrow", ["partySecret"], {}, address(), address(),
    pureCircuits.partyKey(sender.partySecret), pureCircuits.partyKey(arbiter.partySecret));
  await assert.rejects(c.call("depositFunds", stranger, {}, 100n, NOW + 100n, 50n), /Only the sender/);
  await c.call("depositFunds", sender, {}, 100n, NOW + 100n, 50n);
  await assert.rejects(c.call("openDispute", stranger), /Only the sender/);
  await c.call("openDispute", sender);
  const late = { time: NOW + 150n };
  await assert.rejects(c.call("resolveDispute", sender, late, 100n), /Only the arbiter/);
  await assert.rejects(c.call("resolveDispute", stranger, late, 0n), /Only the arbiter/);
  await assert.rejects(c.call("resolveDispute", arbiter, {}, 30n), /window not elapsed/);
  await c.call("resolveDispute", arbiter, late, 30n);
  assert.equal(c.ledger().phase, Phase.REFUNDED);
  assert.equal(c.ledger().deposit, 0n);
});
