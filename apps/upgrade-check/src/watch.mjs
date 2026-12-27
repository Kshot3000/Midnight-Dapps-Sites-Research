// Remembers how a contract looked, to say later what changed. A saved look
// holds public data only: key hashes, the committee and the change count.
import { ChainError } from "./chain.mjs";
import { checkControl } from "./check.mjs";

const FORMAT = "upgrade-check-look-1";
const isHash = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function takeLook(chain, { address = null, at = new Date() } = {}) {
  const { committee, threshold, counter } = chain.authority;
  return {
    format: FORMAT,
    address,
    savedAt: at.toISOString(),
    circuits: Object.entries(chain.operations).map(([name, { keyHash }]) => ({ name, keyHash })),
    authority: { committee, threshold, counter },
  };
}

/** Checks a look that was saved earlier, since a file or browser storage can hold anything. */
export function readLook(value) {
  const { address, savedAt, circuits, authority } = value ?? {};
  const good = value?.format === FORMAT
    && (address === null || isHash(address))
    && typeof savedAt === "string" && !Number.isNaN(Date.parse(savedAt))
    && Array.isArray(circuits) && circuits.every((circuit) => typeof circuit?.name === "string" && (circuit.keyHash === null || isHash(circuit.keyHash)))
    && Array.isArray(authority?.committee) && authority.committee.every((key) => typeof key?.tag === "string" && typeof key.value === "string")
    && isCount(authority.threshold) && isCount(authority.counter);
  if (!good) throw new ChainError("This is not a contract saved by Upgrade Check, or it is damaged.");
  return { format: FORMAT, address, savedAt, circuits, authority };
}

const places = ({ committee }) => committee.map(({ tag, value }) => `${tag} ${value}`).sort();
const controlTitle = ({ circuits, authority }) => checkControl({
  operations: Object.fromEntries(circuits.map(({ name, keyHash }) => [name, { keyHash }])), authority,
}).title;
const count = (number, one) => `${number} ${one}${number === 1 ? "" : "s"}`;

/**
 * What changed between two looks at one contract. The ledger adds exactly one
 * to the count with every maintenance update and accepts no other new value:
 * https://github.com/midnightntwrk/midnight-ledger/blob/main/ledger/src/semantics.rs
 * So an equal count with other keys, or a lower count, means another contract.
 *
 * @param {string} when The day of the first look, as the reader should see it.
 */
export function compareLooks(before, now, when) {
  const [was, is] = [before, now].map(({ circuits }) => new Map(circuits.map(({ name, keyHash }) => [name, keyHash])));
  const names = [...new Set([...was.keys(), ...is.keys()])].sort();
  const replaced = names.filter((name) => was.get(name) && is.get(name) && was.get(name) !== is.get(name));
  const opened = names.filter((name) => !was.get(name) && is.get(name));
  const closed = names.filter((name) => was.get(name) && !is.get(name));
  const [wasKeys, isKeys] = [places(before.authority), places(now.authority)];
  const added = new Set(isKeys.filter((key) => !wasKeys.includes(key))).size;
  const removed = new Set(wasKeys.filter((key) => !isKeys.includes(key))).size;

  const changes = [];
  if (replaced.length) changes.push(`Rules replaced: ${replaced.join(", ")}.`);
  if (opened.length) changes.push(`People can call this now, and could not before: ${opened.join(", ")}.`);
  if (closed.length) changes.push(`People can no longer call this: ${closed.join(", ")}.`);
  if (added || removed) changes.push(`Keys in control: ${added} added, ${removed} removed.`);
  else if (wasKeys.join() !== isKeys.join()) changes.push("The same keys are in control, but some are listed more or less often.");
  if (before.authority.threshold !== now.authority.threshold) {
    changes.push(`Signatures needed for a change: ${before.authority.threshold} before, ${now.authority.threshold} now.`);
  }
  const [oldTitle, newTitle] = [controlTitle(before), controlTitle(now)];
  if (oldTitle !== newTitle) changes.push(`Before: ${oldTitle}. Now: ${newTitle}.`);

  const updates = now.authority.counter - before.authority.counter;
  if (updates < 0 || (updates === 0 && changes.length)) {
    return { outcome: "other", tone: "stop", title: "This is not the contract you saved", text: "The two do not fit together as one contract at two moments. Check that you picked the same network and address.", changes: [] };
  }
  if (!updates) {
    return { outcome: "same", tone: "good", title: `No change since ${when}`, text: "It has the same rules and the same keys in control.", changes };
  }
  if (!changes.length) changes.push("Its rules and the keys in control look the same as before. A change may have been undone, or it touched an older version of a rule, which is not shown here.");
  return { outcome: "changed", tone: "act", title: `Changed since ${when}`, text: `It was changed ${count(updates, "time")}. This shows what is different, not whether the new rules are safe.`, changes };
}
