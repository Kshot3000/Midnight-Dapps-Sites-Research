// "What Does This dApp See?" — static privacy auditor for Compact contracts.
//
// Given a Compact contract's source text, it produces a plain-English
// breakdown in the three buckets a user actually cares about:
//
//   SHARE       — what becomes public: ledger fields, every value a
//                 circuit explicitly passes through disclose(), and the
//                 circuit inputs that get there unprotected.
//   PROVE       — circuits with an assert() that depends on a private
//                 input. It does not judge what the check means.
//   KEEP PRIVATE — witnesses whose value was followed through the source
//                 and not seen reaching disclose(), the ledger or a
//                 returned result without a hash, a commitment or a
//                 comparison in between, and circuit inputs not seen
//                 reaching disclose() or the ledger that way.
//
// A hash or commitment counts as protection only if something in it could be
// a random secret. A number or a yes/no hashed on its own is a warning,
// because anyone can hash every likely value and compare. So is one whose
// salts are all published by the same contract.
//
// It also warns about one hole that leaks nothing but lets anyone act as
// someone else: a check on ownPublicKey(), whose answer the caller chooses.
//
// Among what is shared it names codes that stay the same whenever the same
// person calls, such as a hash of a secret key. They do not say who it is, but
// they connect that person's calls to each other.
//
// This is a STATIC, HEURISTIC read of the source text — it does not
// compile the contract, does not run circuits, and does not prove the
// absence of leaks through channels it cannot see (off-chain witness
// implementations, side channels, metadata, a hashed value of a large type
// that is easy to guess anyway, a salt that is used twice or that others can
// work out some other way).
// Code it cannot follow is a warning, and the witnesses in it are not
// listed as private. Treat a clean report as "no leak of the checked
// shapes was found in the source", never as a security proof.

import { followWitnesses } from "./flow.mjs";
import { readProgram } from "./program.mjs";

const oneLine = (text) => text.replace(/\s+/g, " ").trim();
const shorten = (text) => (text.length > 90 ? `${text.slice(0, 87)}...` : text);
const unique = (items) => [...new Set(items)];

// The text inside every disclose( ... ) in this stretch of source.
function discloseArgs(code, clean, from, to) {
  const args = [];
  const re = /\bdisclose\s*\(/g;
  re.lastIndex = from;
  let m;
  while ((m = re.exec(code)) !== null && m.index < to) {
    const open = re.lastIndex;
    let depth = 1;
    let end = open;
    for (; end < to; end += 1) {
      if (code[end] === "(") depth += 1;
      else if (code[end] === ")" && (depth -= 1) === 0) break;
    }
    args.push(oneLine(clean.slice(open, end)));
  }
  return args;
}

function describe(leak, clean) {
  const { kind, circuit, root, witness, node, field } = leak;
  const via = circuit === root ? "" : ` (the value comes from circuit ${root.name})`;
  if (leak.guess) {
    const where = { disclose: "reaches a disclose() call", ledger: `is used with ${field} on the public ledger`, return: "is returned to the caller" }[kind];
    return `A hash of witness ${witness}() ${where} in circuit ${circuit.name}${via}, and nothing in the hash is both secret and random. What goes in is a number, a yes/no or another small value, so anyone can hash every likely one and see which matches. Mix in a secret random salt, for example with persistentCommit().`;
  }
  if (kind === "disclose") {
    const [arg] = node.args;
    if (node.args.length === 1 && arg.kind === "call" && arg.witness === witness) {
      return `Witness ${witness}() is the whole argument of a disclose() call in circuit ${circuit.name} — the raw private value itself can become public.`;
    }
    const shown = shorten(oneLine(clean.slice(node.start, node.end)));
    return `Witness ${witness}() reaches ${shown} in circuit ${circuit.name}${via} with no hash or commitment on the way — the private value, or something that can reveal it, can become public.`;
  }
  if (kind === "ledger") {
    return `Circuit ${circuit.name} uses witness ${witness}() with ${field} on the public ledger${via} with no hash/commitment step — check the value is not the raw private input.`;
  }
  return `Circuit ${circuit.name} returns witness ${witness}() to its caller with no hash/commitment step — a returned value is public.`;
}

// How a warning names one field of a private value.
function describeLeaf({ source, path }) {
  const whole = typeof source === "string" ? `witness ${source}()` : `input ${source.name} of circuit ${source.circuit.name}`;
  const field = path.split(".").filter((part) => part !== "*").join(".");
  return field ? `${field} in ${whole}` : whole;
}
function describeSaltless({ leaf, salts, circuit }) {
  const names = unique([...salts].map(describeLeaf));
  const many = names.length > 1;
  // An input has one value per call; a witness may answer differently each time.
  const fresh = [...salts].some((salt) => typeof salt.source === "string")
    ? " If your code supplies a fresh random value each time and the published one is not the one in this hash, this is a false alarm."
    : "";
  return `Circuit ${circuit.name} makes a hash of ${describeLeaf(leaf)} public. It is mixed with ${names.join(" and ")}, but this contract makes ${many ? "those" : "that"} public too. What goes in is a number, a yes/no or another small value, so anyone can then hash every likely one with the published salt${many ? "s" : ""} and see which matches. Keep the salt off the ledger.${fresh}`;
}

function describeCallerCheck({ circuit, node, callers }, clean) {
  const others = [...callers].filter((c) => c !== circuit).map((c) => c.name);
  const reach = others.length > 0 ? ` ${others.length === 1 ? "Circuit" : "Circuits"} ${others.join(", ")} ${others.length === 1 ? "relies" : "rely"} on it.` : "";
  return `Circuit ${circuit.name} decides something by ownPublicKey(): ${shorten(oneLine(clean.slice(node.start, node.end)))}. Whoever calls the circuit chooses what ownPublicKey() answers, and Midnight does not compare it with their wallet, so anyone can pass as someone whose public key they know.${reach} To check who is calling, have them prove they know a secret: hash a witness and compare it with a stored hash. ownPublicKey() is fine for saying where to send tokens.`;
}

const CALLER_CHECK = "caller-can-be-faked";
const KINDS = {
  disclose: "witness-disclosed",
  ledger: "possible-raw-witness-to-ledger",
  return: "witness-returned",
};

// `files` holds the other files the contract may import, as { path, source }.
// Only the ones it really imports are read. `path` is where the contract
// itself sits among them, so that "../utils/Math" finds the right one.
export function auditContract(source, name = "contract", { files = [], path = "" } = {}) {
  if (typeof source !== "string" || source.trim() === "") {
    throw new Error("Contract source must be a non-empty string");
  }
  const program = readProgram(source, { files, path });
  const { clean, code, circuits, witnesses, ledgerFields, unseenImports, filesRead, library } = program;

  const warnings = [];
  const seen = new Set();
  const warn = (kind, circuit, witness, detail) => {
    const key = `${kind}|${circuit}|${witness}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push({ kind, circuit, witness, detail });
  };

  const checked = new Map(circuits.map((c) => [c, new Set()]));
  const publicInputs = new Set();
  const unclearInputs = new Set();
  const guessableInputs = new Set();
  const { unread, inputs: followed, saltless, callerChecks, trails } = followWitnesses({
    program,
    onAssert: (circuit, deps) => { for (const w of deps) checked.get(circuit).add(w); },
    onSink: (leak) => {
      const { circuit, witness } = leak;
      if (typeof witness === "object") {
        // Handing an input back to the caller who supplied it is not a leak,
        // and the compiler asks for no disclose() there.
        if (leak.kind === "return" || leak.kind === "import") return;
        if (leak.guess) guessableInputs.add(witness);
        else (leak.sure ? publicInputs : unclearInputs).add(witness);
        return;
      }
      if (leak.kind === "import") {
        warn("not-followed", circuit.name, witness,
          `Circuit ${circuit.name} gives witness ${witness}(), or something made from it, to the contract that imports this file — check what that contract does with it.`);
      } else if (leak.guess) warn("guessable-hash", circuit.name, witness, describe(leak, clean));
      else if (leak.sure) warn(KINDS[leak.kind], circuit.name, witness, describe(leak, clean));
      else {
        warn("not-followed", circuit.name, witness,
          `Witness ${witness}() goes through code this read cannot see before it can become public in circuit ${circuit.name} — check that code by hand.`);
      }
    },
  });
  const saltlessInputs = new Map();
  for (const found of saltless) {
    const { source } = found.leaf;
    if (typeof source === "string") warn("published-salt", found.circuit.name, source, describeSaltless(found));
    else if (!saltlessInputs.has(source)) saltlessInputs.set(source, describeSaltless(found));
  }
  for (const check of callerChecks) warn(CALLER_CHECK, check.circuit.name, null, describeCallerCheck(check, clean));
  const mentions = (circuit, w) => circuit.uses.has(w);
  for (const circuit of unread) {
    for (const w of witnesses.filter((x) => mentions(circuit, x))) {
      warn("not-followed", circuit.name, w,
        `Circuit ${circuit.name} uses witness ${w}() but could not be read in full — check it by hand.`);
    }
  }

  const inputs = followed.map((input) => {
    let status = "private";
    if (publicInputs.has(input)) status = "public";
    else if (unclearInputs.has(input) || unread.includes(input.circuit)) status = "not-followed";
    else if (guessableInputs.has(input) || saltlessInputs.has(input)) status = "guessable";
    const publishedSalt = guessableInputs.has(input) ? undefined : saltlessInputs.get(input);
    return { circuit: input.circuit.name, name: input.name, status, ...(publishedSalt && { publishedSalt }) };
  });

  const flagged = new Set(warnings.map((w) => w.witness));
  const details = circuits.map((c) => ({
    name: c.name,
    disclosed: discloseArgs(code, clean, c.start, c.end),
    usedWitnesses: witnesses.filter((w) => mentions(c, w)),
    checkedInputs: [
      ...witnesses.filter((w) => checked.get(c).has(w)),
      ...followed.filter((input, i) => input.circuit === c && inputs[i].status === "private" && checked.get(c).has(input))
        .map((input) => input.name),
    ],
  }));

  return {
    name,
    share: { ledgerFields, disclosedExpressions: unique(details.flatMap((c) => c.disclosed)) },
    prove: details.filter((c) => c.checkedInputs.length > 0)
      .map((c) => ({ circuit: c.name, privateInputs: c.checkedInputs })),
    keepPrivate: witnesses.filter((w) => !flagged.has(w)),
    inputs,
    trails: trails.map(({ witness, circuits: by, fixed }) => ({ witness, circuits: [...by].map((c) => c.name), ...(fixed.length > 0 && { fixed }) })),
    unreadCircuits: unread.map((c) => c.name),
    unseenImports,
    filesRead,
    library,
    circuits: details,
    warnings,
  };
}

export const LIBRARY_NOTE = "This file is made to be imported, so it was read as if a contract offered every circuit in it. A contract that imports it may use only some of them, and decides what to do with what they return.";

// The top of the report: how to take it, in a few short sentences.
export function headline(report) {
  return report.trails.length > 0 ? `${verdict(report)} Calls from the same person may be connected: see what it shares.` : verdict(report);
}
function verdict({ warnings, inputs, unreadCircuits, unseenImports }) {
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const guessKinds = ["guessable-hash", "published-salt"];
  const guesses = unique(warnings.filter((w) => guessKinds.includes(w.kind)).map((w) => w.witness)).length
    + inputs.filter((i) => i.status === "guessable" || i.publishedSalt).length;
  const fakes = warnings.filter((w) => w.kind === CALLER_CHECK).length;
  const fakeNote = fakes > 0 ? `${plural(fakes, "circuit checks", "circuits check")} who is calling in a way anyone can fake. ` : "";
  const leaks = warnings.filter((w) => !["not-followed", CALLER_CHECK, ...guessKinds].includes(w.kind)).length;
  const shared = inputs.filter((i) => i.status === "public").length;
  const inputNote = shared > 0 ? ` ${plural(shared, "circuit input becomes", "circuit inputs become")} public. Check that ${shared === 1 ? "it is not" : "none of them is"} a secret.` : "";
  const guessNote = guesses > 0 ? `${plural(guesses, "private value", "private values")} can be guessed from a public hash.` : "";
  if (leaks > 0) return `${fakeNote}${plural(leaks, "place", "places")} where a private value can become public. Check that each one is meant to.${guessNote && ` ${guessNote}`}${inputNote}`;
  if (guesses > 0) return `${fakeNote}${guessNote} See the warnings.${inputNote}`;
  if (warnings.length > fakes || unreadCircuits.length > 0 || unseenImports.length > 0 || inputs.some((i) => i.status === "not-followed")) {
    return `${fakeNote}No ${shared > 0 ? "witness " : ""}leak found in the parts this read could follow, but some parts need a check by hand.${inputNote}`;
  }
  if (shared > 0) return `${fakeNote}No witness leak found.${inputNote} This is not a security proof.`;
  return `${fakeNote}No ${fakes > 0 ? "private value was seen leaking" : "checked leak shape found"}. This is not a security proof.`;
}

const inputLabel = ({ circuit, name }) => (circuit === "constructor" ? `Input ${name}, set when the contract is deployed` : `Input ${name} of circuit ${circuit}`);

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);
function describeTrail({ witness, circuits, fixed = [] }) {
  const many = circuits.length > 1;
  const names = listed(circuits);
  const mixed = fixed.length > 0 ? ` It is mixed with ${listed(fixed)} from the ledger, but no call can change ${fixed.length > 1 ? "those" : "that"}.` : "";
  return `Same code every time: ${many ? `circuits ${names} make` : `circuit ${names} makes`} public a hash of witness ${witness}() and nothing that changes.${mixed} If ${witness}() gives a person the same secret on every call, anyone can see which calls are theirs, though the code does not say who they are. That can be on purpose, for example to stop a second vote. If not, mix in something that changes, such as a round number.`;
}

// One line per witness and circuits: a second code made with fixed ledger
// fields adds nothing where a plain one already connects the same calls.
const sameCalls = (a, b) => a.witness === b.witness && a.circuits.join() === b.circuits.join();
const describeTrails = (trails) => unique(trails
  .filter((t) => !t.fixed || !trails.some((other) => !other.fixed && sameCalls(t, other))).map(describeTrail));

// The report's lines, shared by the page and the markdown report.
export function reportLines(report) {
  const { share, prove, keepPrivate, inputs, trails, unreadCircuits, unseenImports, warnings } = report;
  const inputsThat = (status) => inputs.filter((i) => i.status === status);
  const orElse = (lines, empty) => (lines.length > 0 ? lines : [empty]);
  return {
    share: orElse([
      ...share.ledgerFields.map((f) => `Ledger field: ${f}`),
      ...describeTrails(trails),
      ...inputsThat("public").map((i) => `${inputLabel(i)}: all or part of it becomes public, so it must not be a secret`),
      ...share.disclosedExpressions.map((e) => `Disclosed value: ${e}`),
    ], "Nothing found: no ledger fields and no disclose() calls."),
    prove: orElse(prove.map((p) => `Circuit ${p.circuit} has an assert() check that depends on private input(s): ${p.privateInputs.join(", ")}. Read the check itself to see what it proves.`),
      "No assert() check that depends on a private input was found."),
    keepPrivate: orElse([
      ...keepPrivate.map((w) => `Witness: ${w}()`),
      ...inputsThat("private").map(inputLabel),
    ], warnings.some((w) => w.kind !== CALLER_CHECK)
        ? "No witness stays fully private under this heuristic — see warnings."
        : "No witnesses found in this source."),
    warnings: orElse([
      ...warnings.map((w) => `[${w.kind}] ${w.detail}`),
      ...inputs.filter((i) => i.publishedSalt).map((i) => `[published-salt] ${i.publishedSalt}`),
      ...inputsThat("guessable").filter((i) => !i.publishedSalt).map((i) => `[guessable-hash] ${inputLabel(i)}: only a hash of it becomes public, but nothing in the hash is both secret and random. What goes in is a number, a yes/no or another small value, so anyone can hash every likely one and see which matches. If it should stay private, mix in a secret random salt, for example with persistentCommit().`),
      ...unreadCircuits.filter((c) => !warnings.some((w) => w.kind === "not-followed" && w.circuit === c))
        .map((c) => `[not-followed] Circuit ${c} could not be read in full — check it by hand.`),
      ...inputsThat("not-followed").filter((i) => !unreadCircuits.includes(i.circuit))
        .map((i) => `[not-followed] ${inputLabel(i)}: it goes through code this read cannot see before it can become public. Check that code by hand.`),
      ...unseenImports.map((i) => `[not-followed] This source imports ${i}, which you have not added — anything in it is not covered here.`),
    ], `None of the checked leak shapes was found for witnesses: no witness value was seen reaching disclose(), the ledger or a returned result without a hash, commitment or comparison, or in a hash that is easy to guess. ${inputsThat("public").length > 0 ? "Circuit inputs do become public: check the ones listed under It SHARES. " : ""}This is not a security proof.`),
  };
}

export function formatReport(report) {
  const lines = reportLines(report);
  const section = (title, items) => [`## ${title}`, ...items.map((item) => `- ${item}`), ""];
  return [
    `# What does this dApp see? — ${report.name}`,
    "",
    ...(report.filesRead.length > 0 ? [`Imported files read too: ${report.filesRead.join(", ")}.`, ""] : []),
    ...(report.library ? [LIBRARY_NOTE, ""] : []),
    "Static heuristic read of the Compact source. It does not compile or run the contract and is not a security proof.",
    "",
    ...section("It SHARES (public on the ledger)", lines.share),
    ...section("It PROVES (checks on private inputs)", lines.prove),
    ...section("It KEEPS PRIVATE (no leak found by this read)", lines.keepPrivate),
    ...section("Warnings", lines.warnings),
  ].join("\n");
}
