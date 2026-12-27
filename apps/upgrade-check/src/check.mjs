// The decision itself: which circuits need a new key, whether anyone can
// install one, and in what order. Pure functions with no I/O.

// Compact toolchain versions that Midnight.js 6 accepts, from the December
// 2026 release (https://midnight.network/blog/state-of-the-network-december-2026).
const CURRENT_TOOLCHAIN = "0.37.";

/**
 * The fewest different keys that can sign a change. The ledger counts places on
 * the committee, not keys, so a key listed twice signs twice.
 */
export function keysNeeded({ committee, threshold }) {
  const places = new Map();
  for (const { tag, value } of committee) places.set(`${tag} ${value}`, (places.get(`${tag} ${value}`) ?? 0) + 1);
  let signatures = 0;
  let keys = 0;
  for (const count of [...places.values()].sort((a, b) => b - a)) {
    if (signatures >= threshold) break;
    signatures += count;
    keys += 1;
  }
  return keys;
}

/** What the maintenance authority allows, in the order the cases must be tested. */
export function judgeAuthority({ committee, threshold }) {
  const size = committee.length;
  if (threshold === 0) {
    return { kind: "open", canChange: true, text: "The signature threshold is 0, so the ledger accepts a change that nobody signed. Anyone can change this contract." };
  }
  if (threshold > size) {
    return { kind: "locked", canChange: false, text: size === 0
      ? "There is no maintenance committee. Nobody can ever change this contract's keys."
      : `Changes need ${threshold} signatures but the committee has only ${size} ${size === 1 ? "key" : "keys"}. Nobody can ever change this contract's keys.` };
  }
  if (threshold > 1) {
    const keys = keysNeeded({ committee, threshold });
    if (keys < threshold) {
      return { kind: "multi", canChange: true, text: `Changes need ${threshold} of ${size} committee signatures, but the same key is listed more than once, so ${keys === 1 ? "one key alone" : `${keys} keys`} can provide them. Midnight.js signs maintenance updates once, so its built-in calls cannot complete this.` };
    }
    return { kind: "multi", canChange: true, text: `Changes need ${threshold} of ${size} committee signatures. Midnight.js signs maintenance updates with one key, so its built-in calls cannot complete this alone.` };
  }
  if (new Set(committee.map(({ tag, value }) => `${tag} ${value}`)).size > 1) {
    return { kind: "any-one", canChange: true, text: `Any one of ${size} committee keys can change this contract. Midnight.js always signs as the first key on the list.` };
  }
  return { kind: "single", canChange: true, text: "One key controls this contract. Whoever holds it can change what the contract accepts, and if it is lost nobody can." };
}

function compareZkir(before, after) {
  for (const kind of ["zkir", "bzkir"]) {
    if (before.zkir[kind] && after.zkir[kind]) return before.zkir[kind] === after.zkir[kind];
  }
  return null;
}

/** Compares one circuit of the new build with what is there now. */
function compareCircuit(now, next, onChain) {
  if (!now) return "add";
  if (!next) return "drop";
  if (onChain && now.keyHash === null) return "blank";
  if (now.keyHash && next.keyHash) return now.keyHash === next.keyHash ? "same" : "replace";
  const sameZkir = now.zkir && compareZkir(now, next);
  if (sameZkir === true) return "likely-same";
  if (sameZkir === false) return "likely-replace";
  return "unknown";
}

/**
 * Stored data keeps its old layout when keys change, so a new build that
 * expects another layout would misread it. Field names are not stored.
 */
export function compareLedger(before, after) {
  if (!before || !after) return { known: false, changes: [] };
  const shape = ({ name, exported, ...rest }) => JSON.stringify(rest, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value);
  const changes = [];
  for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
    const [old, next] = [before[index], after[index]];
    if (!old) changes.push(`${next.name} is new`);
    else if (!next) changes.push(`${old.name} is gone`);
    else if (shape(old) !== shape(next)) {
      changes.push(old.name === next.name ? `${old.name} changed type or position` : `${old.name} was replaced by ${next.name}`);
    }
  }
  return { known: true, changes };
}

/**
 * Is `previous` really the build behind the contract on chain? A key the new
 * build brings is no mismatch: an upgrade that stopped halfway has some.
 */
function matchDeployed(previous, next, operations) {
  const key = (build, name) => (Object.hasOwn(build.circuits, name) ? build.circuits[name].keyHash : null);
  const keyed = Object.entries(operations).filter(([, { keyHash }]) => keyHash);
  const foreign = keyed.filter(([name, { keyHash }]) => keyHash !== key(previous, name) && keyHash !== key(next, name)).map(([name]) => name);
  const differs = foreign.filter((name) => key(previous, name));
  const confirmed = keyed.some(([name, { keyHash }]) => keyHash === key(previous, name));
  return { differs, trusted: differs.length === 0 && (confirmed || foreign.length === 0) };
}

/**
 * @param {{next: object, previous?: object|null, chain?: object|null}} input
 *   `next` is the new build. `previous` is the build that was deployed.
 *   `chain` is the decoded on-chain state, which wins over `previous`.
 */
export function checkUpgrade({ next, previous = null, chain = null }) {
  if (!previous && !chain) throw new Error("Give the build that was deployed, the contract on chain, or both.");
  const now = chain ? chain.operations : previous.circuits;
  const names = [...new Set([...Object.keys(now), ...Object.keys(next.circuits)])].sort();
  const circuits = names.map((name) => {
    const [current, coming] = [now, next.circuits].map((set) => (Object.hasOwn(set, name) ? set[name] : null));
    let status = compareCircuit(current, coming, Boolean(chain));
    // Without the new key, the deployed build's ZKIR can still hint at the
    // answer, but only if that build really is the one on chain.
    if (status === "unknown" && chain && previous && Object.hasOwn(previous.circuits, name)) {
      const deployed = previous.circuits[name];
      if (deployed.keyHash && deployed.keyHash === current.keyHash) status = compareCircuit({ ...deployed, keyHash: null }, coming, false);
    }
    return { name, status, now: current?.keyHash ?? null, next: coming?.keyHash ?? null, nowTag: current?.keyTag ?? null, nextTag: coming?.keyTag ?? null };
  });
  const having = (...statuses) => circuits.filter(({ status }) => statuses.includes(status)).map(({ name }) => name);

  const steps = [];
  for (const name of having("replace", "likely-replace")) steps.push({ action: "remove", circuit: name }, { action: "insert", circuit: name });
  for (const name of having("add", "blank")) steps.push({ action: "insert", circuit: name });

  const authority = chain ? { ...chain.authority, ...judgeAuthority(chain.authority) } : null;
  const match = chain && previous ? matchDeployed(previous, next, chain.operations) : { differs: [], trusted: true };
  // A layout read from some other build says nothing about this contract.
  const ledger = previous && match.trusted ? compareLedger(previous.ledger, next.ledger) : { known: false, changes: [] };

  const notes = [];
  for (const [label, build] of [["New build", next], ["Deployed build", previous]]) {
    for (const problem of build?.problems ?? []) notes.push(`${label}: ${problem}`);
  }
  if (match.differs.length) {
    notes.push(`The build you gave as deployed is not the one on chain. These keys differ: ${match.differs.join(", ")}. Its data layout was not used.`);
  } else if (!match.trusted) {
    notes.push("None of the keys on chain could be matched to the build you gave as deployed, so its data layout was not used.");
  }
  if (!next.compiler.startsWith(CURRENT_TOOLCHAIN)) {
    notes.push(`The new build was made with toolchain ${next.compiler}. Midnight.js 6.0.0 accepts builds from 0.37.0.`);
  }
  if (having("drop").length) {
    notes.push(`Not in the new build, still callable on chain until its key is removed: ${having("drop").join(", ")}.`);
  }
  if (!chain) notes.push("The contract on chain was not checked, so this does not show whether anyone can still change its keys.");
  if (!ledger.known && match.trusted) {
    notes.push(previous && next.ledger
      ? "The stored data layout was not compared. The deployed build has no contract-info.json, which lists it."
      : previous
        ? "The stored data layout was not compared. The new build has no contract-info.json, which lists it."
        : "The stored data layout was not compared. Add the build that was deployed to check it.");
  }

  const unsure = having("unknown", "likely-same", "likely-replace").length > 0;
  let verdict;
  if (next.problems.length) verdict = "unsure";
  else if (ledger.changes.length) verdict = "layout";
  else if (steps.length && authority && !authority.canChange) verdict = "locked";
  else if (steps.length && !ledger.known) verdict = "unchecked";
  else if (steps.length) verdict = "update";
  else if (having("unknown").length) verdict = "unsure";
  else verdict = "none";

  return { verdict, exact: !unsure, circuits, steps, authority, ledger, notes, compilers: { next: next.compiler, previous: previous?.compiler ?? null } };
}

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Who can change a contract, for someone deciding whether to trust it. Needs no build. */
export function checkControl(chain) {
  const authority = { ...chain.authority, ...judgeAuthority(chain.authority) };
  const keys = keysNeeded(chain.authority);
  const names = Object.keys(chain.operations).sort();
  const callable = names.filter((name) => chain.operations[name].keyHash);
  const power = "Whoever changes it can replace its rules without asking the people who use it, and new rules could move or rewrite anything the contract holds.";
  const answer = {
    open: { tone: "stop", title: "Anyone can change this contract", text: `No signature is needed. ${power}` },
    locked: { tone: "good", title: "Nobody can change this contract", text: "Its rules are fixed for good. That also means a mistake in them can never be repaired." },
    single: { tone: "act", title: "One key can change this contract", text: power },
    "any-one": { tone: "act", title: "Any one of several keys can change this contract", text: power },
    multi: keys === 1
      ? { tone: "act", title: "One key can change this contract", text: `It asks for ${authority.threshold} signatures, but one key is listed often enough to give them all. ${power}` }
      : { tone: "act", title: `It takes ${keys} keys to change this contract`, text: `${keys} different keys have to sign together. ${power}` },
  }[authority.kind];
  const notes = [
    ...(authority.canChange ? ["The chain shows keys, not people. One person may hold several of them."] : []),
    "This covers replacing the contract's rules. The rules themselves can also give someone special powers, such as an admin, and that is not checked here.",
    ...(authority.canChange ? ["This is how the contract stands now. The people in control can hand it to other keys."] : []),
  ];
  const blank = names.filter((name) => !callable.includes(name));
  if (blank.length) notes.push(`Without a key, so nobody can call them now: ${blank.join(", ")}.`);
  return { ...answer, authority: { ...authority, keysNeeded: authority.canChange ? keys : null }, circuits: callable, notes };
}

export const historyText = (counter) => (counter === 0
  ? "It has not been changed since it was deployed."
  : `It has been changed ${plural(counter, "time")} since it was deployed.`);

export function headline({ verdict, exact, steps, circuits, ledger }) {
  const touched = new Set(steps.map(({ circuit }) => circuit)).size;
  switch (verdict) {
    case "none": return exact
      ? { title: "No key changes needed", text: `All ${plural(circuits.filter(({ status }) => status === "same").length, "key")} in the new build match. You can switch to it without touching the contract.` }
      : { title: "Probably no key changes", text: "The circuits are identical, but at least one key was not there to compare. Compile the new build without --skip-zk to be certain." };
    case "update": return {
      title: `${plural(touched, "circuit needs", "circuits need")} a new key`,
      text: `That takes ${plural(steps.length, "maintenance transaction")}. The contract keeps its address and its data.${exact ? "" : " Some keys were missing, so part of this is judged from the circuits alone."}`,
    };
    case "locked": return { title: "This contract cannot be upgraded", text: "The new build needs different keys and nobody can install them. Keep using the deployed build, or deploy the new one as a separate contract." };
    case "unchecked": return {
      title: "Check the stored data first",
      text: `${plural(touched, "circuit needs", "circuits need")} a new key, but nothing here shows that the new build stores its data the same way. If it does not, new keys would misread what the contract already holds. Compare against the full build that was deployed before you change any key.`,
    };
    case "layout": return { title: "Do not swap these keys", text: `The new build stores its data differently: ${ledger.changes.join("; ")}. New keys would not convert what is already stored.` };
    default: return { title: "Not enough to decide", text: "Some keys could not be compared. The notes below say what is missing." };
  }
}

/** Midnight.js 6 code for the steps, or null when its built-in calls cannot do them. */
export function upgradeCode(result, address = "<contract address>") {
  if (result.verdict !== "update" || !result.exact || ["multi", "open"].includes(result.authority?.kind)) return null;
  const list = (action) => result.steps.filter((step) => step.action === action).map(({ circuit }) => circuit);
  const replace = list("remove");
  const insert = list("insert").filter((name) => !replace.includes(name));
  const lines = [
    'import { submitInsertVerifierKeyTx, submitRemoveVerifierKeyTx } from "@midnightntwrk/midnight-js-contracts";',
    "",
    "// providers and compiledContract come from the NEW build.",
    "// The maintenance key must already be in providers.privateStateProvider.",
    `const address = ${JSON.stringify(address)};`,
  ];
  if (replace.length) lines.push(
    "",
    "// A circuit cannot be called between its removal and its insert.",
    "// If this stops halfway, do not rerun it. Check the contract again for the steps left.",
    `for (const circuit of ${JSON.stringify(replace)}) {`,
    "  const key = await providers.zkConfigProvider.getVerifierKey(circuit);",
    "  await submitRemoveVerifierKeyTx(providers, compiledContract, address, circuit);",
    "  await submitInsertVerifierKeyTx(providers, compiledContract, address, circuit, key);",
    "}");
  if (insert.length) lines.push(
    "",
    `for (const circuit of ${JSON.stringify(insert)}) {`,
    "  const key = await providers.zkConfigProvider.getVerifierKey(circuit);",
    "  await submitInsertVerifierKeyTx(providers, compiledContract, address, circuit, key);",
    "}");
  return lines.join("\n");
}

export const STATUS_TEXT = {
  same: "Same key",
  replace: "Replace key",
  add: "Add key",
  blank: "No key on chain, add it",
  drop: "Not in new build",
  "likely-same": "Probably the same",
  "likely-replace": "Replace key (circuit changed)",
  unknown: "Cannot tell",
};
