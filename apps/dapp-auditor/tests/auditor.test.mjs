import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { auditContract, formatReport, headline } from "../src/auditor.mjs";
import { findContracts, findLibraries } from "../src/program.mjs";

const LEAKY = `
pragma language_version 0.28;
import CompactStandardLibrary;
export ledger lastSecret: Bytes<32>;
export ledger counter: Counter;
witness mySecret(): Bytes<32>;
export circuit reveal(): [] {
  counter.increment(1);
  lastSecret = mySecret();
}
export circuit revealViaDisclose(): [] {
  const v = disclose(mySecret());
  counter.increment(1);
}
`;

const CLEAN = `
pragma language_version 0.28;
import CompactStandardLibrary;
export sealed ledger ownerDigest: Bytes<32>;
export ledger accepted: Set<Bytes<32>>;
witness ownerSecret(): Bytes<32>;
witness myPath(x: Bytes<32>): MerkleTreePath<10, Bytes<32>>;
export pure circuit keyOf(secret: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "clean:owner"), secret]);
}
export circuit present(challenge: Bytes<32>): [] {
  const nonce = disclose(challenge);
  assert(disclose(keyOf(ownerSecret()) == ownerDigest), "not owner");
  accepted.insert(nonce);
}
`;

test("empty source is rejected", () => {
  assert.throws(() => auditContract("  "), /non-empty/);
});

test("ledger fields and disclose() expressions are reported as shared", () => {
  const r = auditContract(CLEAN, "clean");
  assert.deepEqual(r.share.ledgerFields, ["ownerDigest", "accepted"]);
  assert.ok(r.share.disclosedExpressions.some((e) => e.includes("challenge")));
});

test("a witness used only behind hashed assert checks stays private and counts as proving", () => {
  const r = auditContract(CLEAN, "clean");
  assert.ok(r.keepPrivate.includes("ownerSecret"));
  assert.ok(r.keepPrivate.includes("myPath"));
  const present = r.prove.find((p) => p.circuit === "present");
  assert.ok(present, "present should be a proving circuit");
  assert.ok(present.privateInputs.includes("ownerSecret"));
  assert.equal(r.warnings.filter((w) => w.witness === "ownerSecret").length, 0);
});

test("a raw witness written to a ledger field is flagged and not listed as private", () => {
  const r = auditContract(LEAKY, "leaky");
  assert.ok(r.warnings.some((w) => w.kind === "possible-raw-witness-to-ledger" && w.witness === "mySecret"));
  assert.ok(!r.keepPrivate.includes("mySecret"));
});

test("a witness passed bare to disclose() is flagged", () => {
  const r = auditContract(LEAKY, "leaky");
  assert.ok(r.warnings.some((w) => w.kind === "witness-disclosed" && w.circuit === "revealViaDisclose"));
});

test("the report renders the three buckets in plain English", () => {
  const md = formatReport(auditContract(CLEAN, "clean"));
  assert.match(md, /## It SHARES/);
  assert.match(md, /## It PROVES/);
  assert.match(md, /## It KEEPS PRIVATE/);
  assert.match(md, /not a security proof/);
});

const HEADER = `
struct Pair { a: Bytes<32>, b: Bytes<32> }
export ledger pub: Bytes<32>;
export ledger n: Uint<64>;
export ledger commitments: Set<Bytes<32>>;
witness s(): Bytes<32>;
witness amt(): Uint<64>;
witness flag(): Boolean;
witness pairs(): Vector<2, Pair>;
circuit publish(x: Bytes<32>): [] { pub = disclose(x); }
circuit same<T>(x: T): T { return x; }
`;
const audit = (body) => auditContract(`${HEADER}export circuit c(): [] { ${body} }`);
const found = (r) => r.warnings.map((w) => `${w.kind}:${w.witness}:${w.circuit}`);

for (const [what, body, expected] of [
  ["inside a tuple", "const x = disclose([s(), s()]);", "witness-disclosed:s:c"],
  ["through a local variable", "const v = s(); pub = disclose(v);", "witness-disclosed:s:c"],
  ["through arithmetic", "n = disclose(amt() + 0);", "witness-disclosed:amt:c"],
  ["through a cast", "n = disclose((amt() as Field) as Uint<64>);", "witness-disclosed:amt:c"],
  ["through a struct field", 'const r = Pair { a: s(), b: pad(32, "") }; pub = disclose(r.a);', "witness-disclosed:s:c"],
  ["through a destructured name", 'const {a: q, b} = Pair { a: s(), b: pad(32, "") }; pub = disclose(q);', "witness-disclosed:s:c"],
  ["through a helper that discloses", "publish(s());", "witness-disclosed:s:publish"],
  ["through a generic helper's result", "pub = disclose(same<Bytes<32>>(s()));", "witness-disclosed:s:c"],
  ["through a fold", 'pub = disclose(fold((acc: Bytes<32>, p: Pair): Bytes<32> => p.a, pad(32, ""), pairs()));', "witness-disclosed:pairs:c"],
  ["inside a loop", "for (const i of 0..3) { n = disclose(amt()); }", "witness-disclosed:amt:c"],
  ["as a Boolean compared with true", "n = disclose(flag() == true ? 1 : 0);", "witness-disclosed:flag:c"],
  ["past a string that looks like a comment", 'assert(n > 0, "// no"); pub = disclose(s());', "witness-disclosed:s:c"],
  ["into a field whose name says commitments", "commitments.insert(s());", "possible-raw-witness-to-ledger:s:c"],
]) {
  test(`a private value is caught ${what}`, () => {
    const r = audit(body);
    assert.deepEqual(found(r), [expected]);
    assert.ok(!r.keepPrivate.includes(expected.split(":")[1]));
  });
}

for (const [what, body] of [
  ["hashed", "pub = disclose(persistentHash<Bytes<32>>(s()));"],
  ["compared, even when the comparison ends in a bracket", "assert(disclose(amt() == disclose(n)), \"no\");"],
  ["used only to pick a yes/no", "n = disclose(amt() > 5 ? 1 : 0);"],
  ["next to a disclosed hash in one struct", "const r = Pair { a: s(), b: persistentHash<Bytes<32>>(s()) }; pub = disclose(r.b);"],
  ["next to a disclosed hash in one tuple", "const [a, b] = [persistentHash<Bytes<32>>(s()), s()]; pub = disclose(a);"],
  ["only named inside a string", 'assert(n > 0, "disclose(s())");'],
]) {
  test(`no false alarm for a private value ${what}`, () => {
    const r = audit(body);
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.keepPrivate, ["s", "amt", "flag", "pairs"]);
  });
}

test("a private value returned by an exported circuit is flagged, by an inner helper it is not", () => {
  const r = auditContract(`${HEADER}circuit inner(): Bytes<32> { return s(); } export circuit out(): Uint<64> { return amt(); }`);
  assert.deepEqual(found(r), ["witness-returned:amt:out"]);
});

test("a private value is caught through a module import that renames it", () => {
  const module = "module M { export circuit get(): Bytes<32> { return s(); } }";
  for (const [line, name] of [["import M prefix K_;", "K_get"], ["import { get as fetched } from M;", "fetched"]]) {
    const r = auditContract(`${line}\n${module}\n${HEADER}export circuit c(): [] { pub = disclose(${name}()); }`);
    assert.deepEqual(found(r), ["witness-disclosed:s:c"]);
    assert.deepEqual(r.unseenImports, []);
  }
});

test("code the auditor cannot see or read is said so, and its witnesses are not called private", () => {
  const unseen = audit("pub = disclose(elsewhere(s()));");
  assert.deepEqual(found(unseen), ["not-followed:s:c"]);
  assert.ok(!unseen.keepPrivate.includes("s"));
  const unread = audit("const v = s() @ 3; n = 1;");
  assert.deepEqual(unread.unreadCircuits, ["c"]);
  assert.deepEqual(found(unread), ["not-followed:s:c"]);
  assert.match(formatReport(audit("@")), /Circuit c could not be read in full/);
  const imported = auditContract(`import CompactStandardLibrary;\nimport "./keys/Secrets" prefix K_;\n${HEADER}`);
  assert.deepEqual(imported.unseenImports, ["./keys/Secrets"]);
  assert.match(formatReport(imported), /imports \.\/keys\/Secrets, which you have not added/);
  for (const r of [unseen, unread, imported]) assert.match(headline(r), /need a check by hand/);
});

test("source built to be slow or deeply nested still ends with an honest answer", () => {
  const nested = audit(`pub = disclose(${"(".repeat(20000)}s()${")".repeat(20000)});`);
  assert.ok(!nested.keepPrivate.includes("s"));
  const chain = Array.from({ length: 60 }, (_, i) => `circuit f${i}(x: Bytes<32>): Bytes<32> { return ${i ? `f${i - 1}(f${i - 1}(x))` : "x"}; }`).join("\n");
  const r = auditContract(`${HEADER}${chain}\nexport circuit c(): [] { pub = disclose(f59(s())); }`);
  assert.ok(!r.keepPrivate.includes("s"));
});

test("PROVE lists only asserts that depend on a private input", () => {
  assert.deepEqual(audit('const a = amt(); assert(n > 0, "x"); n = disclose(a > 1 ? 1 : 0);').prove, []);
  assert.deepEqual(audit('const a = amt(); assert(a > 0, "x");').prove, [{ circuit: "c", privateInputs: ["amt"] }]);
});

const inputsOf = (r) => r.inputs.map((i) => `${i.circuit}.${i.name}:${i.status}`);

for (const [what, circuit, expected] of [
  ["disclosed directly", "export circuit c(x: Bytes<32>): [] { pub = disclose(x); }", ["c.x:public"]],
  ["disclosed inside a helper", "export circuit c(x: Bytes<32>): [] { publish(x); }", ["c.x:public"]],
  ["disclosed one struct field at a time", "export circuit c(p: Pair): [] { pub = disclose(p.a); }", ["c.p:public"]],
  ["destructured in the parameter list", "export circuit c({a: q, b}: Pair): [] { pub = disclose(q); }", ["c.q:public", "c.b:private"]],
  ["written to the ledger in a draft", "export circuit c(x: Uint<64>): [] { n = x; }", ["c.x:public"]],
  ["given to the constructor", "constructor(x: Uint<64>) { n = disclose(x); }", ["constructor.x:public"]],
  ["exported by a list", "export { c }; circuit c(x: Uint<64>): [] { n = disclose(x); }", ["c.x:public"]],
  ["hashed first", "export circuit c(x: Bytes<32>): [] { pub = disclose(persistentHash<Bytes<32>>(x)); }", ["c.x:private"]],
  ["only compared", 'export circuit c(x: Uint<64>): [] { assert(disclose(x > 5), "no"); }', ["c.x:private"]],
  ["only returned to its caller", "export circuit c(x: Uint<64>): Uint<64> { return x; }", ["c.x:private"]],
  ["sent through unseen code", "export circuit c(x: Bytes<32>): [] { pub = disclose(elsewhere(x)); }", ["c.x:not-followed"]],
  ["of an inner or pure circuit", "circuit d(x: Uint<64>): [] { n = disclose(x); } export pure circuit e(x: Uint<64>): Uint<64> { return x; }", []],
]) {
  test(`a circuit input is sorted correctly when ${what}`, () => {
    const r = auditContract(`${HEADER}${circuit}`);
    assert.deepEqual(inputsOf(r), expected);
    assert.deepEqual(r.warnings, []);
  });
}

test("a secret passed in as a circuit input is not given a clean report", () => {
  const r = auditContract("export ledger pub: Bytes<32>;\nexport circuit unlock(password: Bytes<32>): [] { pub = disclose(password); }");
  assert.equal(headline(r), "No witness leak found. 1 circuit input becomes public. Check that it is not a secret. This is not a security proof.");
  assert.match(formatReport(r), /It SHARES[\s\S]*Input password of circuit unlock: all or part of it becomes public[\s\S]*It PROVES/);
  assert.match(formatReport(r), /Circuit inputs do become public: check the ones listed under It SHARES/);
});

const GUESS_HEADER = `
enum Vote { no, yes }
struct Bid { amount: Uint<64>, salt: Bytes<32> }
new type Age = Uint<8>;
export ledger pub: Bytes<32>;
export ledger point: JubjubPoint;
export ledger marks: Set<Bytes<32>>;
witness s(): Bytes<32>;
witness r(): Field;
witness amt(): Uint<64>;
witness vote(): Vote;
witness age(): Age;
witness bid(): Bid;
`;
const guess = (body) => auditContract(`${GUESS_HEADER}export circuit c(): [] { ${body} }`);

for (const [what, body, witness] of [
  ["a number", "pub = disclose(persistentHash<Uint<64>>(amt()));", "amt"],
  ["an enum", "pub = disclose(persistentHash<Vote>(vote()));", "vote"],
  ["a named number type", "pub = disclose(persistentHash<Age>(age()));", "age"],
  ["one number out of a struct", "const { amount, salt } = bid(); pub = disclose(persistentHash<Uint<64>>(amount));", "bid"],
  ["a number beside a fixed label", 'pub = disclose(persistentHash<Vector<2, Bytes<32>>>([pad(32, "app"), (amt() as Field) as Bytes<32>]));', "amt"],
  ["a number hashed twice", "pub = disclose(persistentHash<Bytes<32>>(persistentHash<Uint<64>>(amt())));", "amt"],
  ["a number with a fixed salt", 'marks.insert(persistentCommit<Uint<64>>(amt(), pad(32, "salt")));', "amt"],
  ["a number as a curve point", "point = disclose(ecMulGenerator(amt() as Field));", "amt"],
]) {
  test(`a hash that can be guessed is caught: ${what}`, () => {
    const r = guess(body);
    assert.deepEqual(found(r), [`guessable-hash:${witness}:c`]);
    assert.ok(!r.keepPrivate.includes(witness));
    assert.equal(headline(r), "1 private value can be guessed from a public hash. See the warnings.");
  });
}

for (const [what, body] of [
  ["committed with a secret salt", "pub = disclose(persistentCommit<Uint<64>>(amt(), s()));"],
  ["hashed in one struct with its salt", "pub = disclose(persistentHash<Bid>(bid()));"],
  ["hashed, then hashed again with a secret", "pub = disclose(persistentHash<Vector<2, Bytes<32>>>([persistentHash<Uint<64>>(amt()), s()]));"],
  ["covered by a random curve point", "point = disclose(ecAdd(ecMulGenerator(amt() as Field), ecMulGenerator(r())));"],
  ["hashed only to compare", 'assert(disclose(persistentHash<Uint<64>>(amt()) == pub), "no");'],
]) {
  test(`no guessing alarm for a number ${what}`, () => assert.deepEqual(guess(body).warnings, []));
}

test("a salt that was already published does not protect a number", () => {
  const r = guess("const n = disclose(s()); pub = disclose(persistentCommit<Uint<64>>(amt(), n));");
  assert.deepEqual(found(r), ["witness-disclosed:s:c", "guessable-hash:amt:c"]);
});

test("a guessable circuit input is a warning and is not called private", () => {
  const r = auditContract(`${GUESS_HEADER}export circuit c(pin: Uint<32>): [] { pub = disclose(persistentHash<Uint<32>>(pin)); }`);
  assert.deepEqual(inputsOf(r), ["c.pin:guessable"]);
  assert.match(headline(r), /^1 private value can be guessed/);
  const md = formatReport(r);
  assert.match(md, /\[guessable-hash\] Input pin of circuit c/);
  assert.doesNotMatch(md, /^- Input pin of circuit c$/m);
  assert.doesNotMatch(md, /None of the checked leak shapes/);
});

test("a kept input counts as proving, a public one does not", () => {
  const r = auditContract(`${HEADER}export circuit c(x: Uint<64>, y: Uint<64>): [] { assert(disclose(x > 5), "no"); assert(disclose(y) > 5, "no"); }`);
  assert.deepEqual(r.prove, [{ circuit: "c", privateInputs: ["x"] }]);
});

test("inputs the read lost track of are never called private", () => {
  const r = auditContract(`${HEADER}export circuit c(x: Bytes<32>): [] { pub = disclose(elsewhere(x)); }`);
  assert.match(headline(r), /need a check by hand/);
  const md = formatReport(r);
  assert.match(md, /\[not-followed\] Input x of circuit c/);
  assert.doesNotMatch(md, /^- Input x of circuit c$/m);
});

// Codes that connect one person's calls. `id` is their usual shape.
const trailsOf = (circuits) => auditContract(`${HEADER}
export ledger round: Counter;
export sealed ledger admin: Bytes<32>;
export sealed ledger show: Show;
export ledger topic: Bytes<32>;
export ledger season: Bytes<32>;
struct Show { id: Bytes<32>; }
constructor(t: Bytes<32>) { topic = disclose(t); season = disclose(t); }
export circuit nextSeason(n: Bytes<32>): [] { season = disclose(n); }
export circuit nextRound(): [] { round.increment(1); }
witness salt(): Bytes<32>;
witness keyFor(x: Bytes<32>): Bytes<32>;
witness path(): MerkleTreePath<10, Bytes<32>>;
circuit id(k: Bytes<32>): Bytes<32> { return persistentHash<Vector<2, Bytes<32>>>([pad(32, "app:id"), k]); }
${circuits}`).trails.map((t) => `${t.witness}:${t.circuits.join("+")}`);

for (const [what, circuits, expected] of [
  ["in two circuits", "export circuit a(): [] { commitments.insert(disclose(id(s()))); } export circuit b(): [] { const k = s(); pub = disclose(id(k)); }", ["s:a+b"]],
  ["inside a helper, named by the circuits people call", "circuit who(): Bytes<32> { return disclose(id(s())); } export circuit a(): [] { pub = who(); } export circuit b(): [] { commitments.insert(who()); }", ["s:a+b"]],
  ["hashed twice", "export circuit a(): [] { pub = disclose(id(id(s()))); }", ["s:a"]],
  ["mixed with the contract's own address", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([kernel.self().bytes, s()])); }", ["s:a"]],
  ["under two different labels, which do not match each other", 'export circuit a(): [] { pub = disclose(id(s())); } export circuit b(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([pad(32, "app:b"), s()])); }', ["s:a", "s:b"]],
  ["mixed with a sealed ledger field", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([admin, s()])); }", ["s:a"]],
  ["mixed with one field of a sealed struct", "export circuit a(): [] { const { id } = show; pub = disclose(persistentHash<Vector<2, Bytes<32>>>([show.id, s()])); }", ["s:a"]],
  ["mixed with a field only the constructor sets", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([topic.read(), s()])); }", ["s:a"]],
]) {
  test(`a code that is the same on every call is named: ${what}`, () => assert.deepEqual(trailsOf(circuits), expected));
}

for (const [what, circuits] of [
  ["mixed with the round number", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([round.read() as Field as Bytes<32>, s()])); }"],
  ["mixed with a ledger field a later circuit changes", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([season, s()])); }"],
  ["mixed with a field changed through a helper", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([topic, s()])); } circuit set(t: Bytes<32>): [] { topic = t; } export circuit b(t: Bytes<32>): [] { set(disclose(t)); }"],
  ["mixed with a field that a circuit this read cannot follow may change", "export circuit a(): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([topic, s()])); } export circuit b(): [] { topic = @; }"],
  ["mixed with an input", "export circuit a(x: Bytes<32>): [] { pub = disclose(persistentHash<Vector<2, Bytes<32>>>([x, s()])); }"],
  ["a commitment with its own salt", "export circuit a(): [] { pub = disclose(persistentCommit<Bytes<32>>(s(), salt())); }"],
  ["a witness asked for something different each time", "export circuit a(x: Bytes<32>): [] { pub = disclose(id(keyFor(x))); }"],
  ["a Merkle root, which everyone in the tree shares", "export circuit a(): [] { const r = merkleTreePathRoot<10, Bytes<32>>(path()); pub = disclose(persistentHash<MerkleTreeDigest>(r)); }"],
  ["only compared", 'export circuit a(): [] { assert(disclose(id(s()) == admin), "no"); }'],
  ["only set when the contract is deployed", "constructor() { admin = disclose(id(s())); }"],
]) {
  test(`no trail is reported for a hash ${what}`, () => assert.deepEqual(trailsOf(circuits), []));
}

test("a trail is explained under SHARE and in the headline, and is not a warning", () => {
  const r = audit("pub = disclose(persistentHash<Bytes<32>>(s()));");
  assert.deepEqual(r.warnings, []);
  assert.match(formatReport(r), /Same code every time: circuit c makes public a hash of witness s\(\) and nothing that changes\. If s\(\) gives/);
  assert.match(headline(r), /Calls from the same person may be connected/);
  assert.doesNotMatch(headline(auditContract(CLEAN)), /connected/);
});

test("a trail names the ledger fields mixed in, and two fields of one struct make two codes", () => {
  const load = (body) => auditContract(`${HEADER}
struct Show { id: Bytes<32>; town: Bytes<32>; }
export sealed ledger show: Show;
${body}`);
  const mix = (field) => `pub = disclose(persistentHash<Vector<2, Bytes<32>>>([${field}, s()]));`;
  const r = load(`export circuit a(): [] { ${mix("show.id")} } export circuit b(): [] { ${mix("show.town")} }`);
  assert.deepEqual(r.trails, [{ witness: "s", circuits: ["a"], fixed: ["show"] }, { witness: "s", circuits: ["b"], fixed: ["show"] }]);
  assert.match(formatReport(r), /nothing that changes\. It is mixed with show from the ledger, but no call can change that\. If/);
  const both = formatReport(load(`export circuit a(): [] { ${mix("show.id")} pub = disclose(persistentHash<Bytes<32>>(s())); }`));
  assert.equal(both.match(/Same code every time/g).length, 1);
});

test("VeilVote: the code that stops a second vote is named, though it mixes in the proposal", async () => {
  const source = await readFile(new URL("../../veil-vote/contract/veil-vote.compact", import.meta.url), "utf8");
  assert.deepEqual(auditContract(source).trails, [{ witness: "secretKey", circuits: ["cast"], fixed: ["proposalId"] }]);
});

test("our own contracts: joining a savings circle leaves a code, paying in each round does not", async () => {
  const trails = async (path) => auditContract(await readFile(new URL(`../../${path}`, import.meta.url), "utf8")).trails;
  assert.deepEqual(await trails("rosca/contract/rosca.compact"), [{ witness: "memberSecret", circuits: ["join"] }]);
  assert.deepEqual(await trails("compact-playground/snippets/b9-identity-private-behavior-public.compact"), [{ witness: "localSecretKey", circuits: ["act"] }]);
});

test("rosca: the inputs that become public are named", async () => {
  const load = (path) => readFile(new URL(`../../${path}.compact`, import.meta.url), "utf8");
  const rosca = inputsOf(auditContract(await load("rosca/contract/rosca")));
  assert.ok(rosca.includes("contribute.amount:public"));
  assert.ok(rosca.includes("commitDraw.now:public"));
  assert.ok(rosca.includes("constructor.capacity:public"));
});

// The auditor run against this repo's own contracts, with every warning
// expected. The ones listed are real: ROSCA names the member's slot and
// reveals draw seeds, and Silent Gavel publishes the winning
// price. Its opened bids go on the ledger encrypted, which the auditor
// cannot tell from a plain disclosure, so it warns there too. Escrow's are
// the same kind: it hands its shielded coin to the network, which hides it, and
// seals a split offer with a pad, and the auditor can see neither.
for (const [path, secrets, expected] of [
  ["nightattest/contract/nightattest", ["holderSecret"], []],
  ["nightpass/contract/nightpass", ["holderSecret"], []],
  ["blackbox/contract/threshold-escrow", ["reporterSecret"], []],
  ["eligibility/contract/eligibility", ["holderSecret", "holderAttribute"], []],
  ["escrow/contract/escrow", ["arbiterSecret"], ["witness-disclosed:amountOpening:collect", "witness-disclosed:amountOpening:fund",
    "witness-disclosed:coinIndex:collect", "witness-disclosed:payTo:collect", "witness-disclosed:splitShare:offerSplit"]],
  ["nightward/contract/nightward", ["holderSecret", "holderPurpose", "holderCriteriaClass"], []],
  ["payroll/contract/payroll", ["holderSecret", "holderSalary"], []],
  ["veil-vote/contract/veil-vote", ["secretKey"], []],
  ["same-price/contract/same-price", [], []],
  ["veil-vote-cardano/contract/veil-vote-cardano", ["walletSignature", "ticketSecret", "choice"], []],
  ["rosca/contract/rosca", ["memberSecret"], ["witness-disclosed:memberSlot:requireMember", "witness-disclosed:drawSeed:revealDraw"]],
  ["silent-gavel/contract/silent-gavel", ["reserveOpening", "handoffScalar"], ["witness-disclosed:bidOpening:revealBid", "witness-disclosed:openedBids:finalize"]],
]) {
  test(`${path.split("/")[0]}: read in full, with exactly the expected warnings`, async () => {
    const src = await readFile(new URL(`../../${path}.compact`, import.meta.url), "utf8");
    const r = auditContract(src);
    assert.ok(r.share.ledgerFields.length > 0, "expected public ledger fields");
    assert.deepEqual(r.unreadCircuits, []);
    assert.deepEqual(found(r).sort(), [...expected].sort());
    for (const secret of secrets) assert.ok(r.keepPrivate.includes(secret), `${secret} should be private`);
  });
}

// --- Contracts split over several files ---

const PRAGMA = "import CompactStandardLibrary;\n";
const SECRET = "witness secret(): Bytes<32>;\n";
const file = (path, body) => ({ path, source: `module ${path.split("/").at(-1).replace(".compact", "")} {\nimport CompactStandardLibrary;\n${body}\n}` });
const PUBLISHES = "export ledger seen: Bytes<32>;\nexport circuit put(x: Bytes<32>): [] { seen = disclose(x); }";
const statuses = (r) => r.inputs.map((i) => `${i.circuit}.${i.name}:${i.status}`);

test("a private value handed to an imported file that was not added is never called private", () => {
  for (const use of ["K_put(secret());", "K_seen.insert(secret());", "map(K_put, [secret()]);"]) {
    const r = auditContract(`${PRAGMA}import "./Keys" prefix K_;\n${SECRET}export circuit c(): [] { ${use} }`);
    assert.deepEqual(found(r), ["not-followed:secret:c"], use);
    assert.deepEqual(r.keepPrivate, [], use);
  }
  const input = auditContract(`${PRAGMA}import "./Keys" prefix K_;\nexport circuit c(x: Bytes<32>): [] { K_put(x); }`);
  assert.deepEqual(statuses(input), ["c.x:not-followed"]);
  // A value that was hashed first is fine.
  const hashed = auditContract(`${PRAGMA}import "./Keys" prefix K_;\n${SECRET}export circuit c(): [] { K_put(disclose(persistentHash<Bytes<32>>(secret()))); }`);
  assert.deepEqual(hashed.warnings, []);
});

test("a private value is followed into the imported file once it is added", () => {
  const source = `${PRAGMA}import "./Keys" prefix K_;\n${SECRET}export circuit c(): [] { K_put(secret()); }`;
  const r = auditContract(source, "c", { files: [file("Keys.compact", PUBLISHES), file("Unused.compact", PUBLISHES)] });
  assert.deepEqual(found(r), ["witness-disclosed:secret:put"]);
  assert.deepEqual(r.filesRead, ["Keys.compact"]);
  assert.deepEqual(r.unseenImports, []);
  assert.deepEqual(r.share.ledgerFields, ["seen"]);
  assert.match(formatReport(r), /Imported files read too: Keys\.compact/);
});

test("the same name in two files is kept apart", () => {
  const wrapper = (body) => auditContract(`${PRAGMA}import "./A" prefix A_;\nimport "./B" prefix B_;\nexport circuit put(x: Bytes<32>): [] { ${body} }`, "c", {
    files: [file("A.compact", PUBLISHES), file("B.compact", "export circuit put(x: Bytes<32>): [] { assert(x == x, \"\"); }")],
  });
  assert.deepEqual(statuses(wrapper("A_put(x);")), ["put.x:public"]);
  assert.deepEqual(statuses(wrapper("B_put(x);")), ["put.x:private"]);
});

test("imports are found by folder, and the wrong one of two same-named files is never guessed", () => {
  const files = [file("lib/a/Keys.compact", PUBLISHES), file("lib/b/Keys.compact", "export circuit put(x: Bytes<32>): [] { }")];
  const status = (target, path) => auditContract(`${PRAGMA}import "${target}" prefix K_;\nexport circuit c(x: Bytes<32>): [] { K_put(x); }`, "c", { files, path });
  assert.deepEqual(statuses(status("../lib/a/Keys", "app/main.compact")), ["c.x:public"]);
  assert.deepEqual(statuses(status("../lib/b/Keys", "app/main.compact")), ["c.x:private"]);
  const unsure = status("./Keys", "app/main.compact");
  assert.deepEqual(statuses(unsure), ["c.x:not-followed"]);
  assert.deepEqual(unsure.unseenImports, ["./Keys"]);
});

test("re-exports, chosen names, include files and circular imports are followed", () => {
  const files = [
    file("Outer.compact", 'import { put as store } from "./Inner";\nexport { store };'),
    file("Inner.compact", `import "./Outer" prefix O_;\n${PUBLISHES}`),
    { path: "shared.compact", source: `${SECRET}/* an unclosed comment ends with its file` },
  ];
  const r = auditContract(`${PRAGMA}include "shared";\nimport Outer;\nexport { store };\nexport circuit c(): [] { store(secret()); }`, "c", { files });
  assert.deepEqual(found(r), ["witness-disclosed:secret:put"]);
  assert.deepEqual(statuses(r), ["put.x:public"]);
  assert.deepEqual(r.filesRead, ["shared.compact", "Outer.compact", "Inner.compact"]);
  assert.deepEqual(auditContract('include "gone";').unseenImports, ["gone"]);
});

test("an imported file's own types decide what can be guessed", () => {
  const typed = (type) => file("Ages.compact", `struct Entry { value: ${type}; }\nwitness entry(): Entry;\nexport ledger seen: Bytes<32>;\nexport circuit put(): [] { seen = disclose(persistentHash<Entry>(entry())); }`);
  // The contract has a type with the same name that is not guessable.
  const source = `${PRAGMA}import Ages;\nstruct Entry { value: Bytes<32>; }\nexport { put };`;
  assert.deepEqual(found(auditContract(source, "c", { files: [typed("Uint<8>")] })), ["guessable-hash:entry:put"]);
  assert.deepEqual(found(auditContract(source, "c", { files: [typed("Bytes<32>")] })), []);
});

test("files that can be audited by themselves are told from files made to be imported", () => {
  const contract = { path: "main.compact", source: `${PRAGMA}export circuit c(): [] { }` };
  assert.deepEqual(findContracts([file("Keys.compact", PUBLISHES), contract, { path: "empty.compact", source: "" }]), [contract]);
});

test("a library file is audited on its own, with the inputs its circuits make public", () => {
  const lib = file("Keys.compact", `${SECRET}${PUBLISHES}
    export circuit own(x: Bytes<32>): [] { assert(persistentHash<Bytes<32>>(x) == seen, "no"); }
    circuit inner(y: Bytes<32>): [] { seen = disclose(y); }`);
  const r = auditContract(lib.source);
  assert.equal(r.library, true);
  assert.deepEqual(statuses(r), ["put.x:public", "own.x:private"]);
  assert.match(headline(r), /^No witness leak found\. 1 circuit input becomes public/);
  assert.match(formatReport(r), /made to be imported/);
  assert.equal(auditContract(`${HEADER}${lib.source}`).library, false);
});

test("a private value a library hands back is neither called private nor a leak", () => {
  for (const given of ["secret()", "persistentHash<Uint<8>>(age())"]) {
    const r = auditContract(file("Keys.compact", `${SECRET}witness age(): Uint<8>;\nexport circuit key(): Bytes<32> { return ${given}; }`).source);
    assert.deepEqual(r.warnings.map((w) => w.kind), ["not-followed"]);
    assert.ok(!r.keepPrivate.includes(r.warnings[0].witness));
    assert.match(r.warnings[0].detail, /contract that imports this file/);
    assert.match(headline(r), /need a check by hand/);
  }
  const hashed = auditContract(file("Keys.compact", `${SECRET}export circuit key(): Bytes<32> { return persistentHash<Bytes<32>>(secret()); }`).source);
  assert.deepEqual(hashed.keepPrivate, ["secret"]);
});

test("library files are told from contracts", () => {
  const lib = file("Keys.compact", PUBLISHES);
  const contract = { path: "main.compact", source: `${lib.source}\n${PRAGMA}export circuit c(): [] { }` };
  assert.deepEqual(findLibraries([lib, contract, { path: "empty.compact", source: "" }]), [lib]);
});

test("Bytes[...] values, signature checks and the newer hashes are read", () => {
  const run = (body) => found(auditContract(`${PRAGMA}${SECRET}witness signature(): Ed25519Signature;
    export ledger pub: Bytes<33>; export ledger short: Bytes<32>; export ledger key: Curve25519Point;
    export circuit c(): [] { ${body} }`));
  assert.deepEqual(run("pub = disclose(Bytes[7, ...secret()]);"), ["witness-disclosed:secret:c"]);
  assert.deepEqual(run("short = disclose(persistentHash<Bytes<33>>(Bytes[7, ...secret()]));"), []);
  assert.deepEqual(run('assert(disclose(ed25519Verify<32>(short, signature(), key)), "no");'), []);
  assert.deepEqual(run("short = disclose(keccak256<Bytes<32>>(secret()));"), []);
});

const SALT_HEADER = `import CompactStandardLibrary;
export ledger pub: Bytes<32>; export ledger pub2: Bytes<32>; export ledger seen: Set<Bytes<32>>;
struct Opening { age: Uint<8>, salt: Bytes<32> }
witness age(): Uint<8>; witness salt(): Bytes<32>; witness key(): Bytes<32>;
witness salts(): Vector<2, Bytes<32>>; witness opening(): Opening;
`;
const salted = (circuits) => auditContract(SALT_HEADER + circuits);
const saltAlarms = (r) => [
  ...r.warnings.filter((w) => w.kind === "published-salt").map((w) => `${w.witness}:${w.circuit}`),
  ...r.inputs.filter((i) => i.publishedSalt).map((i) => `${i.circuit}.${i.name}`),
];
const COMMIT = "pub = persistentCommit<Uint<8>>(age(), salt());";

for (const [what, circuits, expected] of [
  ["in the same circuit", `export circuit c(): [] { ${COMMIT} pub2 = disclose(salt()); }`, ["age:c"]],
  ["in another circuit", `export circuit c(): [] { ${COMMIT} } export circuit d(): [] { seen.insert(disclose(salt())); }`, ["age:c"]],
  ["before the commitment is made", `export circuit d(): [] { pub2 = disclose(salt()); } export circuit c(): [] { ${COMMIT} }`, ["age:c"]],
  ["through a helper circuit", "circuit h(v: Uint<8>, s: Bytes<32>): Bytes<32> { return persistentCommit<Uint<8>>(v, s); } export circuit c(): [] { const s = salt(); pub = h(age(), s); pub2 = disclose(s); }", ["age:c"]],
  ["as circuit inputs", "export circuit c(pin: Uint<16>, r: Bytes<32>): [] { pub = disclose(persistentCommit<Uint<16>>(pin, r)); pub2 = disclose(r); }", ["c.pin"]],
  ["as fields of one struct input", "export circuit c(o: Opening): [] { pub = disclose(persistentCommit<Uint<8>>(o.age, o.salt)); pub2 = disclose(o.salt); }", ["c.o"]],
  ["with both salts of a nested hash", "export circuit c(): [] { pub = persistentHash<Vector<2, Bytes<32>>>([persistentCommit<Uint<8>>(age(), salt()), key()]); pub2 = disclose(salt()); seen.insert(disclose(key())); }", ["age:c"]],
]) {
  test(`a salt that is published is caught: ${what}`, () => assert.deepEqual(saltAlarms(salted(circuits)), expected));
}

for (const [what, circuits] of [
  ["the salt stays private", `export circuit c(): [] { ${COMMIT} }`],
  ["only a hash of the salt is public", `export circuit c(): [] { ${COMMIT} pub2 = persistentHash<Bytes<32>>(salt()); }`],
  ["another secret still covers it", "export circuit c(): [] { pub = persistentHash<[Uint<8>, Bytes<32>, Bytes<32>]>([age(), salt(), key()]); pub2 = disclose(salt()); }"],
  ["a different element of the vector is published", "export circuit c(): [] { const s = salts(); pub = persistentCommit<Uint<8>>(age(), s[0]); pub2 = disclose(s[1]); }"],
  ["the commitment never becomes public", "export circuit c(): [] { const x = persistentCommit<Uint<8>>(age(), salt()); pub2 = disclose(salt()); }"],
  ["the value is opened on purpose", `export circuit c(): [] { ${COMMIT} } export circuit open(): [] { seen.insert(disclose(salt())); pub2 = disclose(age() as Field as Bytes<32>); }`],
  ["an input salt is only handed back to its caller", "export circuit c(pin: Uint<16>, r: Bytes<32>): Bytes<32> { pub = disclose(persistentCommit<Uint<16>>(pin, r)); return r; }"],
]) {
  test(`no published-salt alarm when ${what}`, () => assert.deepEqual(saltAlarms(salted(circuits)), []));
}

test("a value covered only by a published salt is not called private", () => {
  const r = salted(`export circuit c(): [] { ${COMMIT} pub2 = disclose(salt()); }`);
  assert.ok(!r.keepPrivate.includes("age"));
  assert.equal(headline(r), "1 place where a private value can become public. Check that each one is meant to. 1 private value can be guessed from a public hash.");
  assert.match(formatReport(r), /\[published-salt\] Circuit c makes a hash of witness age\(\) public\. It is mixed with witness salt\(\), but this contract makes that public too/);
});

test("a struct's published salt is reported even though the struct is already listed as public", () => {
  const md = formatReport(salted("export circuit c(o: Opening): [] { pub = disclose(persistentCommit<Uint<8>>(o.age, o.salt)); pub2 = disclose(o.salt); }"));
  assert.match(md, /\[published-salt\] Circuit c makes a hash of age in input o of circuit c public\. It is mixed with salt in input o/);
});

const CALLER_HEADER = `import CompactStandardLibrary;
export ledger owner: ZswapCoinPublicKey; export ledger ownerHash: Bytes<32>; export ledger salted: Bytes<32>;
export ledger admins: Set<ZswapCoinPublicKey>; export ledger balances: Map<ZswapCoinPublicKey, Uint<64>>;
export ledger n: Counter; export ledger open: Boolean;
witness nonce(): Bytes<32>;
constructor() { assert(ownPublicKey() != default<ZswapCoinPublicKey>, ""); owner = disclose(ownPublicKey()); }
`;
const callers = (circuits) => auditContract(CALLER_HEADER + circuits);
const fakes = (r) => r.warnings.filter((w) => w.kind === "caller-can-be-faked").map((w) => w.circuit);

for (const [what, circuits, expected] of [
  ["in an assert", 'export circuit c(): [] { assert(ownPublicKey() == owner, "no"); }', ["c"]],
  ["by its bytes, after disclose()", 'export circuit c(): [] { const me = disclose(ownPublicKey()); assert(me.bytes == owner.bytes, "no"); }', ["c"]],
  ["through a hash", 'export circuit c(): [] { assert(persistentHash<ZswapCoinPublicKey>(ownPublicKey()) == ownerHash, "no"); }', ["c"]],
  ["by looking it up on the ledger", 'export circuit c(): [] { assert(admins.member(disclose(ownPublicKey())), "no"); }', ["c"]],
  ["by the balance kept under it", 'export circuit c(v: Uint<64>): [] { assert(balances.lookup(disclose(ownPublicKey())) >= disclose(v), "no"); }', ["c"]],
  ["in a helper that answers yes or no", 'circuit mine(): Boolean { return ownPublicKey() == owner; } export circuit c(): [] { assert(mine(), "no"); }', ["c"]],
  ["in a helper that takes the key", 'circuit only(who: ZswapCoinPublicKey): [] { assert(who == owner, "no"); } export circuit c(): [] { only(ownPublicKey()); }', ["only"]],
  ["in an if", "export circuit c(): [] { if (ownPublicKey() == owner) { n.increment(1); } }", ["c"]],
  ["in a conditional", "export circuit c(): [] { open = ownPublicKey() == owner ? true : false; }", ["c"]],
  ["hashed with a salt the contract publishes", 'export circuit c(): [] { assert(disclose(persistentCommit<ZswapCoinPublicKey>(ownPublicKey(), nonce()) == ownerHash), "no"); salted = disclose(nonce()); }', ["c"]],
]) {
  test(`a check on ownPublicKey() is caught ${what}`, () => {
    const r = callers(circuits);
    assert.deepEqual(r.unreadCircuits, []);
    assert.deepEqual(fakes(r), expected);
    assert.match(headline(r), /^1 circuit checks who is calling in a way anyone can fake\. /);
  });
}

for (const [what, circuits] of [
  ["it only says where tokens go", 'export circuit c(coin: ShieldedCoinInfo): [] { receiveShielded(disclose(coin)); const sent = sendImmediateShielded(disclose(coin), left<ZswapCoinPublicKey, ContractAddress>(ownPublicKey()), 1); if (disclose(sent.change.is_some)) { n.increment(1); } }'],
  ["the key is only stored", "export circuit c(): [] { admins.insert(disclose(ownPublicKey())); }"],
  ["it is checked for being empty", 'export circuit c(): [] { assert(disclose(ownPublicKey() != default<ZswapCoinPublicKey>), "no"); }'],
  ["an if only keeps the caller's own entry", "export circuit c(): [] { const me = disclose(ownPublicKey()); if (!balances.member(me)) { balances.insert(me, 0); } }"],
  ["a secret salt is part of the check", 'export circuit c(): [] { assert(disclose(persistentCommit<ZswapCoinPublicKey>(ownPublicKey(), nonce()) == ownerHash), "no"); }'],
  ["the address is only told apart from a contract's", 'export circuit c(): [] { const to = left<ZswapCoinPublicKey, ContractAddress>(ownPublicKey()); assert(to.is_left, "no"); }'],
]) {
  test(`no caller alarm when ${what}`, () => assert.deepEqual(fakes(callers(circuits)), []));
}

test("a check that can be faked is not reported as a leak", () => {
  const r = callers('circuit only(): [] { assert(ownPublicKey() == owner, "no"); } export circuit a(): [] { only(); } export circuit b(): [] { only(); }');
  assert.equal(headline(r), "1 circuit checks who is calling in a way anyone can fake. No private value was seen leaking. This is not a security proof.");
  assert.deepEqual(r.keepPrivate, ["nonce"]);
  assert.match(formatReport(r), /\[caller-can-be-faked\] Circuit only decides something by ownPublicKey\(\): assert\(ownPublicKey\(\) == owner, "no"\)\..*Circuits a, b rely on it\./);
});
