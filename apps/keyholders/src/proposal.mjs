// A proposal is a plain file that travels between keyholders. Everyone
// rebuilds the update from its contents before showing, signing or sending
// it, so what a holder reads is exactly what they sign.
import {
  ContractMaintenanceAuthority, ContractOperationVersion, ContractOperationVersionedVerifierKey, CostModel, Intent,
  MaintenanceUpdate, ReplaceAuthority, Transaction, VerifierKeyInsert, VerifierKeyRemove, signData, signatureVerifyingKey, verifySignature,
} from "@midnightntwrk/ledger-v9";
import { keySlot } from "./contract.mjs";
import { KeyholdersError, fromHex, sha256, toHex } from "./hex.mjs";

const FORMAT = "keyholders-proposal/1";
export const MAX_HOLDERS = 32;
// Compact names only. Anything else could be dressed up to look like another circuit.
const CIRCUIT = /^[A-Za-z_$][\w$.#-]{0,127}$/;
const bad = (what) => new KeyholdersError(`This proposal file is not valid: ${what}.`);

export const keyId = ({ tag, value }) => `${tag}:${value}`;
export const sameKey = (a, b) => keyId(a) === keyId(b);

export function parsePublicKey(text) {
  const clean = String(text).trim().toLowerCase().replace(/^0x/, "").replace(/^(schnorr|ecdsa)[:\s]+/, "");
  if (/^[0-9a-f]{64}$/.test(clean)) return { tag: "schnorr", value: clean };
  if (/^0[23][0-9a-f]{64}$/.test(clean)) return { tag: "ecdsa", value: clean };
  throw new KeyholdersError(`"${String(text).trim().slice(0, 24)}" is not a public key. It should be 64 hexadecimal characters.`);
}

function checkPublicKey(key, what) {
  const length = { schnorr: 64, ecdsa: 66 }[key?.tag];
  if (!length || typeof key.value !== "string" || key.value.length !== length || /[^0-9a-f]/.test(key.value)) throw bad(`${what} is not a public key`);
  return { tag: key.tag, value: key.value };
}

function checkCommittee({ committee, threshold }) {
  if (!Array.isArray(committee) || committee.length > MAX_HOLDERS) throw bad(`it can name at most ${MAX_HOLDERS} keyholders`);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1000) throw bad("the number of signatures needed is out of range");
  return { committee: committee.map((key) => checkPublicKey(key, "a new keyholder")), threshold };
}

function checkChange(change) {
  if (change?.type === "authority") return { type: "authority", ...checkCommittee(change) };
  if (!["insert", "remove"].includes(change?.type)) throw bad("it holds a kind of change Keyholders does not know");
  if (typeof change.circuit !== "string" || !CIRCUIT.test(change.circuit)) throw bad("a circuit name is not a Compact name");
  if (!["v3", "v4"].includes(change.slot)) throw bad(`${change.circuit} names an unknown key slot`);
  const { type, circuit, slot } = change;
  if (type === "remove") return { type, circuit, slot };
  const key = String(change.key).toLowerCase();
  if (keySlot(fromHex(key, `The new key for ${circuit}`)) !== slot) throw bad(`the new key for ${circuit} does not fit its slot`);
  return { type, circuit, slot, key };
}

/** Reads a proposal and keeps only fields that are understood. */
export function parseProposal(input) {
  let file = input;
  if (typeof input === "string") {
    if (input.length > 5_000_000) throw bad("it is too large");
    try { file = JSON.parse(input); } catch { throw new KeyholdersError("That is not a Keyholders proposal file."); }
  }
  if (file?.format !== FORMAT) throw new KeyholdersError("That is not a Keyholders proposal file.");
  if (typeof file.network !== "string" || !/^[a-z0-9-]{1,32}$/.test(file.network)) throw bad("the network name is missing");
  if (typeof file.address !== "string" || !/^[0-9a-f]{64}$/.test(file.address)) throw bad("the contract address is missing");
  if (!Number.isInteger(file.counter) || file.counter < 0 || file.counter >= 2 ** 32 - 1) throw bad("the change number is missing");
  if (!Array.isArray(file.changes) || !file.changes.length || file.changes.length > 512) throw bad("it changes nothing");
  const changes = file.changes.map(checkChange);
  if (changes.findIndex(({ type }) => type === "authority") !== -1 && changes.findIndex(({ type }) => type === "authority") !== changes.length - 1) {
    throw bad("the change of keyholders must come last, and only once");
  }
  const seen = new Set();
  for (const { type, circuit, slot } of changes) {
    if (seen.has(`${type} ${circuit} ${slot}`)) throw bad(`${circuit} is changed twice`);
    seen.add(`${type} ${circuit} ${slot}`);
  }
  if (!Array.isArray(file.signatures) || file.signatures.length > 4 * MAX_HOLDERS) throw bad("the signatures are missing");
  const signatures = file.signatures.map((entry) => {
    if (typeof entry?.signature !== "string" || !/^[0-9a-f]{128}$/.test(entry.signature)) throw bad("a signature is damaged");
    return { key: checkPublicKey(entry.key, "a signer"), signature: entry.signature };
  });
  return { format: FORMAT, network: file.network, address: file.address, counter: file.counter, changes, signatures };
}

export const formatProposal = (proposal) => `${JSON.stringify(proposal, null, 2)}\n`;

/**
 * @param {{network: string, address: string, contract: object, keys?: Record<string, Uint8Array>, remove?: string[], authority?: {committee: object[], threshold: number}|null}} input
 *   `keys` holds the verifier keys of a new build. Keys already on chain are skipped.
 */
export async function createProposal({ network, address, contract, keys = {}, remove = [], authority = null }) {
  const changes = [];
  const drop = (circuit) => {
    const now = Object.hasOwn(contract.circuits, circuit) ? contract.circuits[circuit] : null;
    if (!now?.hash) return;
    if (!now.slot) throw new KeyholdersError(`${circuit} holds a key in a format Keyholders does not know.`);
    changes.push({ type: "remove", circuit, slot: now.slot });
  };
  for (const circuit of [...remove].sort()) {
    if (Object.hasOwn(keys, circuit)) throw new KeyholdersError(`${circuit} cannot be both removed and replaced.`);
    if (!contract.circuits[circuit]?.hash) throw new KeyholdersError(`${circuit} has no key on chain to remove.`);
    drop(circuit);
  }
  for (const circuit of Object.keys(keys).sort()) {
    const slot = keySlot(keys[circuit]);
    if (!slot) throw new KeyholdersError(`The new key for ${circuit} is in a format this ledger does not accept.`);
    if (Object.hasOwn(contract.circuits, circuit) && contract.circuits[circuit].hash === await sha256(keys[circuit])) continue;
    drop(circuit);
    changes.push({ type: "insert", circuit, slot, key: toHex(keys[circuit]) });
  }
  if (authority) {
    const same = authority.threshold === contract.threshold && authority.committee.length === contract.committee.length
      && authority.committee.every((key, index) => sameKey(key, contract.committee[index]));
    if (!same) changes.push({ type: "authority", ...authority });
  }
  if (!changes.length) throw new KeyholdersError("Nothing would change. The contract already looks like this.");
  return parseProposal({ format: FORMAT, network, address: address.trim().replace(/^0x/i, "").toLowerCase(), counter: contract.counter, changes, signatures: [] });
}

/** The ledger's own update, without signatures. */
function buildUpdate({ address, changes, counter }) {
  const updates = changes.map((change) => {
    if (change.type === "authority") return new ReplaceAuthority(new ContractMaintenanceAuthority(change.committee, change.threshold, BigInt(counter + 1)));
    if (change.type === "remove") return new VerifierKeyRemove(change.circuit, new ContractOperationVersion(change.slot));
    return new VerifierKeyInsert(change.circuit, new ContractOperationVersionedVerifierKey(change.slot, fromHex(change.key)));
  });
  try {
    return new MaintenanceUpdate(address, updates, BigInt(counter));
  } catch (cause) {
    throw new KeyholdersError("The ledger does not accept this change.", { cause });
  }
}

/** A short code for the exact change, to compare by phone or in person. */
export async function proposalCode(proposal) {
  const hash = await sha256(buildUpdate(proposal).dataToSign);
  return hash.slice(0, 24).match(/.{4}/g).join(" ");
}

const isValid = (data, { key, signature }) => {
  try { return verifySignature(key, data, { tag: key.tag, value: signature }); } catch { return false; }
};

/** One entry per holder who has really signed, and how many entries were no good. */
export function checkSignatures(proposal, contract) {
  const data = buildUpdate(proposal).dataToSign;
  const signed = new Map();
  let ignored = 0;
  for (const entry of proposal.signatures) {
    if (contract.committee.some((key) => sameKey(key, entry.key)) && isValid(data, entry)) signed.set(keyId(entry.key), entry);
    else ignored += 1;
  }
  return { signed, ignored };
}

export function signProposal(proposal, contract, { secret }) {
  const key = signatureVerifyingKey(secret);
  if (!contract.committee.some((member) => sameKey(member, key))) throw new KeyholdersError("Your key is not one of this contract's keyholders, so it cannot sign.");
  if (proposal.counter !== contract.counter) throw new KeyholdersError("The contract has changed since this proposal was made. Ask for a new one.");
  const signature = signData(secret, buildUpdate(proposal).dataToSign).value;
  return { ...proposal, signatures: [...proposal.signatures.filter((entry) => !sameKey(entry.key, key)), { key, signature }] };
}

/** Joins the signatures of copies of the same proposal. */
export function mergeProposals(first, ...others) {
  const content = ({ network, address, counter, changes }) => JSON.stringify({ network, address, counter, changes });
  const data = buildUpdate(first).dataToSign;
  const signatures = new Map();
  for (const proposal of [first, ...others]) {
    if (content(proposal) !== content(first)) throw new KeyholdersError("Those files propose different changes, so their signatures cannot be joined.");
    for (const entry of proposal.signatures) if (isValid(data, entry)) signatures.set(keyId(entry.key), entry);
  }
  return { ...first, signatures: [...signatures.values()] };
}

/** The signed update, once enough holders agree. */
export function finishUpdate(proposal, contract) {
  if (proposal.counter !== contract.counter) throw new KeyholdersError("The contract has changed since this proposal was made. Ask for a new one.");
  const { signed } = checkSignatures(proposal, contract);
  let update = buildUpdate(proposal);
  let count = 0;
  for (const [index, key] of contract.committee.entries()) {
    const entry = signed.get(keyId(key));
    if (!entry || count === contract.threshold) continue;
    update = update.addSignature(BigInt(index), { tag: key.tag, value: entry.signature });
    count += 1;
  }
  if (contract.threshold > contract.committee.length) throw new KeyholdersError("Nobody can change this contract any more.");
  if (count < contract.threshold) throw new KeyholdersError(`This needs ${contract.threshold} signatures and has ${count}.`);
  return update;
}

const noProof = async () => { throw new Error("A maintenance update has nothing to prove."); };

/** The transaction a wallet can pay for and send. It holds no contract calls, so nothing is proven. */
export async function buildTransaction(proposal, contract, networkId, minutes = 30) {
  const update = finishUpdate(proposal, contract);
  const intent = Intent.new(new Date(Date.now() + minutes * 60_000)).addMaintenanceUpdate(update);
  const unproven = Transaction.fromParts(networkId, undefined, undefined, intent);
  return unproven.prove({ lookupKey: async () => undefined, check: noProof, prove: noProof }, CostModel.initialCostModel());
}
