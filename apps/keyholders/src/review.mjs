// Says in plain words what a proposal would do to the contract as it is now,
// what would make the ledger refuse it, and what a holder should think twice about.
import { fromHex, sha256 } from "./hex.mjs";
import { checkSignatures, keyId, sameKey } from "./proposal.mjs";

export const shortKey = ({ value }) => `${value.slice(0, 8)}…${value.slice(-6)}`;
const list = (names) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Who can change a contract, in one sentence. */
export function describeControl({ committee, threshold }) {
  const holders = new Set(committee.map(keyId)).size;
  if (threshold > committee.length) return "Nobody can change this contract.";
  if (threshold === 0) return "No signature is needed, so anyone may be able to change this contract.";
  if (holders === 1) return "One key controls this contract.";
  if (threshold === 1) return `Any one of ${holders} keyholders can change this contract.`;
  return `Changes need ${threshold} of ${plural(committee.length, "keyholder")}.`;
}

function reviewControl(next, contract, you, warnings) {
  const has = (set, key) => set.some((member) => sameKey(member, key));
  const joining = next.committee.filter((key) => !has(contract.committee, key));
  const leaving = contract.committee.filter((key) => !has(next.committee, key));
  const locks = next.threshold > next.committee.length;
  const lines = [`Now: ${describeControl(contract)}`, `After: ${describeControl(next)}`];
  if (joining.length) lines.push(`Joining: ${list(joining.map(shortKey))}`);
  if (leaving.length) lines.push(`Leaving: ${list(leaving.map(shortKey))}`);

  if (locks) warnings.push("After this, nobody can ever change this contract again. It cannot be undone.");
  else {
    if (next.threshold === 0) warnings.push("After this, no signature is needed. Anyone may be able to change the contract.");
    if (you && has(contract.committee, you) && !has(next.committee, you)) warnings.push("This removes your own key. You will have no say in later changes.");
    const repeated = next.committee.length - new Set(next.committee.map(keyId)).size;
    if (repeated) warnings.push("The same key is listed more than once, so one person's signature counts more than once.");
    if (next.threshold > 0 && next.threshold < contract.threshold) warnings.push(`Fewer people will have to agree: ${next.threshold} instead of ${contract.threshold}.`);
    if (next.threshold === 1) warnings.push(next.committee.length === 1 ? "One person alone will control the contract." : "Any one keyholder alone will be able to change the contract.");
    if (next.threshold > 0 && next.threshold === next.committee.length) warnings.push("Every keyholder must sign from now on. If one key is lost, nobody can ever change the contract again.");
  }
  return { kind: "control", title: locks ? "Give up control for good" : "Change who controls the contract", lines };
}

/**
 * @param {{proposal: object, contract: object, build?: object|null, you?: object|null}} input
 *   `build` is the holder's own compile, read with Upgrade Check's readBuild.
 *   `you` is the holder's public key.
 */
export async function reviewProposal({ proposal, contract, build = null, you = null }) {
  const problems = [];
  const warnings = [];
  const changes = [];
  const slots = Object.fromEntries(Object.entries(contract.circuits).map(([name, { slot }]) => [name, new Set(slot ? [slot] : [])]));

  if (contract.threshold > contract.committee.length) problems.push("Nobody can change this contract any more.");
  if (proposal.counter !== contract.counter) {
    problems.push(proposal.counter < contract.counter
      ? "The contract has changed since this proposal was made, so its signatures no longer count."
      : "This proposal is meant for a later state of the contract than the one on chain.");
  }

  const byCircuit = new Map();
  for (const change of proposal.changes) {
    if (change.type !== "authority") byCircuit.set(change.circuit, { ...byCircuit.get(change.circuit), [change.type]: change });
  }
  // The ledger runs the changes in order, and one that fails stops them all.
  for (const change of proposal.changes) {
    if (change.type === "authority") continue;
    const held = (slots[change.circuit] ??= new Set());
    if (change.type === "remove" && !held.delete(change.slot)) problems.push(`${change.circuit} has no such key on chain to remove.`);
    if (change.type === "insert") {
      if (held.has(change.slot)) problems.push(`${change.circuit} already has a key in that slot. It has to be removed first.`);
      held.add(change.slot);
    }
  }

  let unmatched = 0;
  let unchecked = 0;
  for (const [circuit, { insert, remove }] of byCircuit) {
    const now = Object.hasOwn(contract.circuits, circuit) ? contract.circuits[circuit] : null;
    const lines = [];
    let match = null;
    if (insert) {
      const hash = await sha256(fromHex(insert.key));
      const own = build && Object.hasOwn(build.circuits, circuit) ? build.circuits[circuit].keyHash : null;
      match = own ? (own === hash ? "yes" : "no") : null;
      if (match === "no" || (build && !own)) unmatched += 1;
      if (!build) unchecked += 1;
      lines.push(now?.hash ? `Key ${now.hash.slice(0, 12)} becomes ${hash.slice(0, 12)}` : `New key ${hash.slice(0, 12)}`);
      if (build) lines.push(match === "yes" ? "Matches your own build" : match === "no" ? "Does not match your own build" : "Your build has no key for this circuit");
    }
    if (now?.more) warnings.push(`${circuit} also holds an older key or extra data that this change leaves in place.`);
    else if (insert && !remove && now?.hash) warnings.push(`${circuit} keeps its old key too, so the old code stays callable.`);
    if (!insert) warnings.push(`Nobody will be able to call ${circuit} after this.`);
    changes.push({ kind: "circuit", circuit, match, title: insert ? (now?.hash ? `Replace the code behind ${circuit}` : `Add a circuit called ${circuit}`) : `Switch off ${circuit}`, lines });
  }
  if (unmatched) warnings.unshift(`${plural(unmatched, "new key does", "new keys do")} not match your own build. Do not sign until you know why.`);
  if (unchecked) warnings.push("You cannot tell from a key what the new code does. Compile the source yourself and add that folder to check it.");
  if (build?.problems.length) warnings.push(...build.problems.map((problem) => `Your build: ${problem}`));

  const authority = proposal.changes.find(({ type }) => type === "authority");
  if (authority) changes.push(reviewControl(authority, contract, you, warnings));

  const { signed, ignored } = checkSignatures(proposal, contract);
  if (ignored) warnings.push(`${plural(ignored, "signature")} in this file ${ignored === 1 ? "is" : "are"} not valid for this contract and ${ignored === 1 ? "was" : "were"} ignored.`);
  const holders = contract.committee.map((key) => ({ key, signed: signed.has(keyId(key)), you: Boolean(you && sameKey(key, you)) }));
  const have = holders.filter((holder) => holder.signed).length;
  return { changes, problems, warnings, holders, have, need: contract.threshold, ready: !problems.length && have >= contract.threshold };
}
