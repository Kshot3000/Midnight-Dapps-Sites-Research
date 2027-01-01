// Follows private values through Compact source text.
//
// A small parser for the statements and expressions Compact circuits use,
// plus a walk that tracks where each witness value, and each value handed to
// an exported circuit, goes: through local variables, tuples, structs,
// arithmetic and helper circuits, up to the places where a value can become
// public. A hash hides a value only if it cannot be guessed, so numbers and
// yes/no values hashed with nothing secret are tracked too. It never runs or
// compiles the contract. Anything it cannot read is reported as not followed,
// never as private.

// Compact standard library calls whose result does not give the input back.
const HIDING = new Set([
  "persistentHash", "transientHash", "persistentCommit", "transientCommit",
  "merkleTreePathRoot", "merkleTreePathRootNoLeafHash", "hashToCurve",
  "ecMulGenerator", "ecMul", "evolveNonce", "tokenType",
  "keccak256", "sha512", "secp256k1EthereumAddress",
]);
// Standard library calls that carry their input through to the result.
const CARRYING = new Set([
  "pad", "some", "none", "left", "right", "slice",
  "degradeToTransient", "upgradeFromTransient", "constructJubjubPoint",
  "jubjubPointX", "jubjubPointY", "secp256k1PointX", "secp256k1PointY",
  "curve25519PointX", "curve25519PointY", "ecNeg", "neg", "inv",
  "serialize", "deserialize",
]);
// Hashes whose result does not point at one person: everyone in a Merkle tree
// gets the same root, and a coin's next nonce is made to be used once.
const ONE_FOR_MANY = new Set(["merkleTreePathRoot", "merkleTreePathRootNoLeafHash", "evolveNonce"]);
// Signature checks answer yes or no, as a comparison does.
const VERIFYING = new Set(["ed25519Verify", "jubjubSchnorrVerify", "secp256k1EcdsaVerify"]);
// Calls that mix their inputs, so a secret random one covers the others.
const BLENDING = new Set(["ecAdd"]);
const COMPARISONS = new Set(["==", "!=", "<", ">", "<=", ">="]);
const PRECEDENCE = {
  "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4,
  "+": 6, "-": 6, "*": 7,
};
const CAST_PRECEDENCE = 5;
const MAX_STEPS = 500_000;

// Blank comments (and, in `code`, string contents too) without moving any
// character, so positions in `code` point at the same text in `clean`.
export function prepareSource(source) {
  const blank = (s) => s.replace(/[^\n]/g, " ");
  const pattern = /"(?:\\.|[^"\\\n])*"|\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*/g;
  const clean = source.replace(pattern, (m) => (m[0] === '"' ? m : blank(m)));
  const code = source.replace(pattern, (m) => (m[0] === '"' ? `"${blank(m.slice(1, -1))}"` : blank(m)));
  return { clean, code };
}

export function tokenize(code) {
  const tokens = [];
  const re = /"[^"\n]*"|0x[0-9a-fA-F]+|\d[\d_]*|[A-Za-z_$][\w$]*|\.\.\.|\.\.|=>|==|!=|<=|>=|&&|\|\||\+=|-=|[^\s]/g;
  for (const m of code.matchAll(re)) tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  return tokens;
}

export const isName = (text) => text !== undefined && /^[A-Za-z_$]/.test(text);

export class Parser {
  constructor(tokens, at = 0) {
    this.tokens = tokens;
    this.at = at;
  }

  peek(ahead = 0) { return this.tokens[this.at + ahead]?.text; }
  next() {
    if (this.at >= this.tokens.length) throw new Error("unexpected end of source");
    return this.tokens[this.at++].text;
  }
  accept(text) {
    if (this.peek() !== text) return false;
    this.at += 1;
    return true;
  }
  expect(text) {
    if (!this.accept(text)) throw new Error(`expected ${text}, found ${this.peek()}`);
  }
  name() {
    if (!isName(this.peek())) throw new Error(`expected a name, found ${this.peek()}`);
    return this.next();
  }

  // --- Types: { name, args }, or { items } for a tuple ---
  type() {
    if (this.accept("[")) {
      const items = [];
      while (!this.accept("]")) { items.push(this.type()); this.accept(","); }
      return { items };
    }
    if (this.accept("#")) return { name: this.next(), args: [] };
    if (!/^[\w$"]/.test(this.peek() ?? "")) throw new Error("expected a type");
    let name = this.next();
    while (this.accept(".")) name = this.name();
    const args = this.peek() === "<" ? this.typeArguments() : [];
    if (this.accept("..")) return { name: "..", args: [name, this.next()] };
    return { name, args };
  }
  typeArguments() {
    const args = [];
    this.expect("<");
    while (!this.accept(">")) {
      args.push(this.type());
      if (this.peek() !== ">") this.expect(",");
    }
    return args;
  }
  // `name<...>` is a generic use only when a call or struct value follows.
  skipGenericUse() {
    if (this.peek() !== "<") return;
    const start = this.at;
    try {
      this.typeArguments();
      if (this.peek() === "(" || this.peek() === "{") return;
    } catch { /* a less-than comparison */ }
    this.at = start;
  }

  // --- Patterns and parameters ---
  pattern() {
    const entries = [];
    if (this.accept("[")) {
      for (let i = 0; !this.accept("]"); i += 1) {
        if (this.accept(",")) continue;
        entries.push([String(i), this.pattern()]);
        if (this.peek() !== "]") this.expect(",");
      }
      return { entries };
    }
    if (this.accept("{")) {
      while (!this.accept("}")) {
        const key = this.name();
        entries.push([key, this.accept(":") ? this.pattern() : { name: key }]);
        if (this.peek() !== "}") this.expect(",");
      }
      return { entries };
    }
    return { name: this.name() };
  }
  parameters() {
    const params = [];
    this.expect("(");
    while (!this.accept(")")) {
      const param = this.pattern();
      if (this.accept(":")) param.type = this.type();
      params.push(param);
      if (this.peek() !== ")") this.expect(",");
    }
    return params;
  }

  // --- Statements ---
  endStatement() {
    if (this.peek() !== "}") this.expect(";");
  }
  block() {
    const body = [];
    this.expect("{");
    while (!this.accept("}")) body.push(this.statement());
    return { kind: "block", body };
  }
  statement() {
    if (this.peek() === "{") return this.block();
    if (this.accept(";")) return { kind: "block", body: [] };
    if (this.accept("const")) {
      const bindings = [];
      do {
        const pattern = this.pattern();
        if (this.accept(":")) this.type();
        this.expect("=");
        bindings.push({ pattern, value: this.expression() });
      } while (this.accept(","));
      this.endStatement();
      return { kind: "const", bindings };
    }
    if (this.accept("if")) {
      this.expect("(");
      const test = this.sequence();
      this.expect(")");
      const branches = [this.statement()];
      if (this.accept("else")) branches.push(this.statement());
      return { kind: "if", test, branches };
    }
    if (this.accept("for")) {
      this.expect("(");
      this.expect("const");
      const pattern = this.pattern();
      this.expect("of");
      const over = [this.expression()];
      if (this.accept("..")) over.push(this.expression());
      this.expect(")");
      return { kind: "for", pattern, over, body: this.statement() };
    }
    if (this.accept("return")) {
      const value = [";", "}"].includes(this.peek()) ? null : this.sequence();
      this.endStatement();
      return { kind: "return", value };
    }
    const value = this.sequence();
    this.endStatement();
    return { kind: "expression", value };
  }

  // --- Expressions ---
  sequence() {
    const items = [this.expression()];
    while (this.accept(",")) items.push(this.expression());
    return items.length === 1 ? items[0] : { kind: "sequence", items };
  }
  expression() {
    const start = this.at;
    const left = this.conditional();
    if (["=", "+=", "-="].includes(this.peek())) {
      this.next();
      return this.span({ kind: "assign", target: left, value: this.expression() }, start);
    }
    return left;
  }
  span(node, start) {
    node.start = this.tokens[start].start;
    node.end = this.tokens[this.at - 1].end;
    return node;
  }
  conditional() {
    const start = this.at;
    const test = this.binary(1);
    if (!this.accept("?")) return test;
    const yes = this.expression();
    this.expect(":");
    return this.span({ kind: "conditional", test, yes, no: this.expression() }, start);
  }
  binary(least) {
    const start = this.at;
    let left = this.unary();
    for (;;) {
      const op = this.peek();
      if (op === "as" && CAST_PRECEDENCE >= least) {
        this.next();
        this.type();
        this.span(left = { kind: "carry", items: [left], cast: true }, start);
      } else if (Object.hasOwn(PRECEDENCE, op ?? "") && PRECEDENCE[op] >= least) {
        this.next();
        left = this.span({ kind: "binary", op, left, right: this.binary(PRECEDENCE[op] + 1) }, start);
      } else return left;
    }
  }
  unary() {
    const start = this.at;
    if (this.accept("!") || this.accept("-")) return this.span({ kind: "carry", items: [this.unary()] }, start);
    return this.postfix();
  }
  postfix() {
    const start = this.at;
    let node = this.primary();
    for (;;) {
      if (this.accept(".")) {
        const name = this.next();
        this.skipGenericUse();
        node = this.peek() === "("
          ? { kind: "method", object: node, name, args: this.callArguments() }
          : { kind: "member", object: node, name };
      } else if (this.accept("[")) {
        const index = this.expression();
        this.expect("]");
        node = index.kind === "number"
          ? { kind: "member", object: node, name: index.text }
          : { kind: "carry", items: [node, index], element: true };
      } else return node;
      this.span(node, start);
    }
  }
  callArguments() {
    const args = [];
    this.expect("(");
    while (!this.accept(")")) {
      args.push(this.arrow() ?? this.expression());
      if (this.peek() !== ")") this.expect(",");
    }
    return args;
  }
  arrow() {
    if (this.peek() !== "(") return null;
    const start = this.at;
    let params;
    try {
      params = this.parameters();
      if (this.accept(":")) this.type();
      this.expect("=>");
    } catch {
      this.at = start;
      return null;
    }
    const body = this.peek() === "{" ? this.block() : { kind: "return", value: this.expression() };
    return this.span({ kind: "arrow", params, body }, start);
  }
  // Items of a tuple or struct value. Named or positional parts keep their
  // own values; a spread makes the parts impossible to tell apart.
  parts(close, named) {
    const items = [];
    while (!this.accept(close)) {
      if (this.accept("...")) items.push({ key: null, value: this.expression() });
      else if (named && isName(this.peek()) && this.peek(1) === ":") {
        const key = this.name();
        this.next();
        items.push({ key, value: this.expression() });
      } else items.push({ key: named ? null : String(items.length), value: this.expression() });
      if (this.peek() !== close) this.expect(",");
    }
    return items;
  }
  primary() {
    const start = this.at;
    const text = this.next();
    if (text === "(") {
      const inner = this.sequence();
      this.expect(")");
      return inner;
    }
    if (text === "[" || (text === "Bytes" && this.accept("["))) return this.span({ kind: "parts", items: this.parts("]", false) }, start);
    if (/^\d/.test(text)) return this.span({ kind: "number", text }, start);
    if (text[0] === '"') return this.span({ kind: "literal" }, start);
    if (text === "true" || text === "false") return this.span({ kind: "boolean" }, start);
    if (!isName(text)) throw new Error(`cannot read ${text}`);
    if (text === "default" && this.peek() === "<") {
      this.typeArguments();
      return this.span({ kind: "literal", empty: true }, start);
    }
    this.skipGenericUse();
    if (this.peek() === "(") return this.span({ kind: "call", name: text, args: this.callArguments() }, start);
    if (this.accept("{")) return this.span({ kind: "parts", items: this.parts("}", true) }, start);
    return this.span({ kind: "name", name: text }, start);
  }
}

// Whether a value of this type could be a random secret. Booleans, enums,
// short Bytes and numbers up to Uint<128>, the size of a token amount, are
// taken as guessable. Anything unknown is given the benefit of the doubt.
function canBeRandom(type, named, depth = 0) {
  if (!type || depth > 6) return true;
  const inner = (t) => canBeRandom(t, named, depth + 1);
  if (type.items) return type.items.some(inner);
  if (type.fields) return type.fields.some(([, t]) => inner(t));
  if (named.has(type.name)) return inner(named.get(type.name));
  const [first, second] = type.args;
  if (type.name === "Boolean") return false;
  if (type.name === "Uint") return Number(first?.name) > 128;
  if (type.name === "Bytes") return !(Number(first?.name) < 16);
  if (type.name === "Vector") return !(Number(first?.name) < 64) || inner(second);
  return true;
}

// What is known about a value:
//   raw    — private values it carries unprotected: a witness's name, or an
//            input object ({ circuit, name }) for a value the caller hands in
//   unsure — private values that went through code this read cannot see
//   deps   — every one that influences it, hashed or compared included
//   guess  — private values it carries only hashed, with nothing random in the
//            hash, so trying every likely value finds the real one
//   random — whether it carries something private that could be random
//   parts  — the same per tuple position or struct field, when known
// The next four say which hashes stop protecting anything once their salt is
// public. They hold "leaves": one field of a private value, as made by leafOf.
//   leaves — the leaves it carries unprotected
//   thin   — guessable leaves it carries only in a hash with nothing random
//   salts  — every random leaf that went into it, through hashes as well
//   masks  — guessable leaves in a hash, each with the salts that cover it
//   callers — traces of ownPublicKey(), kept through hashes, comparisons and
//             disclose(), because a check on any of them can be faked:
//             { salts, looked } holds the random leaves hashed along with it
//             and whether it was only used to look something up on the ledger
// The last two find codes that connect one person's calls to each other.
//   codes  — each hash it carries that is made from one random witness value
//            and nothing that changes between calls: { recipe, witness }
//   recipe — how it was made, if only from constants, ledger fields and
//            witnesses called with no arguments; null if anything else went
//            in. The same recipe gives the same value, as long as the
//            witnesses answer the same and no call changes those fields.
const TRACKED = ["raw", "unsure", "deps", "guess", "leaves", "thin", "salts", "masks", "callers", "codes"];
const NOTHING = { ...Object.fromEntries(TRACKED.map((key) => [key, new Set()])), random: false, parts: null, recipe: null };
const MAX_RECIPE = 2_000;
// A ledger field in a recipe, marked so that no text in the source looks like one.
const fieldMark = (id) => `\0${id}\0`;
const fieldsIn = (recipe) => [...new Set([...recipe.matchAll(/\0([^\0]*)\0/g)].map((m) => m[1]))];
// The recipe of a step made from these values, or null if one has none.
function recipeOf(step, values) {
  if (values.some((v) => v.recipe === null)) return null;
  const recipe = `${step}(${values.map((v) => v.recipe).join(",")})`;
  return recipe.length > MAX_RECIPE ? null : recipe;
}
function join(values, parts = null) {
  const merged = TRACKED.map((key) => [key, new Set(values.flatMap((v) => [...v[key]]))]);
  return { ...Object.fromEntries(merged), random: values.some((v) => v.random), parts, recipe: null };
}
// Stands for whatever unseen code may have mixed in. It never becomes public.
const UNKNOWN_SALT = { source: null, path: "", random: true };
const maskWith = (hidden, salts) => (salts.size > 0 ? [...hidden].map((leaf) => ({ leaf, salts })) : []);
const conceal = (value) => ({ ...NOTHING, deps: value.deps, callers: value.callers });
const CALLER = { ...NOTHING, callers: new Set([{ salts: new Set(), looked: false }]) };
const unnamed = (value) => ({ ...value, callers: new Set() });
const lookedUp = (value) => ({ ...value, callers: new Set([...value.callers].map((c) => ({ ...c, looked: true }))) });
// Unseen code may or may not cover a guessable hash with the random value
// that came along, so that is unsure as well.
const obscure = (value) => ({
  ...value,
  raw: new Set(),
  unsure: new Set([...value.raw, ...value.unsure, ...(value.random ? value.guess : [])]),
  guess: value.random ? new Set() : value.guess,
  leaves: new Set(),
  thin: value.random ? new Set() : value.thin,
  salts: new Set([...value.salts, UNKNOWN_SALT]),
  masks: new Set(),
  codes: new Set(),
  parts: null,
  recipe: null,
});
// A hash protects what goes in only if part of it cannot be guessed.
// Finding a covered value by trying takes every salt in the outer hash too.
const hash = (value) => {
  const weak = new Set([...value.leaves].filter((leaf) => !leaf.random).concat([...value.thin]));
  if (!value.random && value.unsure.size === 0) {
    return { ...conceal(value), guess: new Set([...value.raw, ...value.guess]), thin: weak };
  }
  const inner = [...value.masks].map(({ leaf, salts }) => ({ leaf, salts: new Set([...salts, ...value.salts]) }));
  // Whoever makes this hash match has to know the random values in it.
  const callers = new Set([...value.callers].map((c) => ({ ...c, salts: new Set([...c.salts, ...value.salts]) })));
  return { ...conceal(value), callers, random: true, salts: value.salts, masks: new Set([...inner, ...maskWith(weak, value.salts)]) };
};
// A hash of one random witness value and constants is the same code each time.
// Two random values make a commitment, which an app is meant to use once.
function asCode(hashed, value, recipe) {
  const once = value.salts.size === 1 && value.deps.size === 1 && value.thin.size === 0 && value.masks.size === 0
    && [...value.leaves].every((leaf) => leaf.random);
  return { ...hashed, recipe, codes: recipe !== null && once ? new Set([{ recipe, witness: [...value.deps][0] }]) : new Set() };
}
// Adding a private random value to a hash covers it, as in an encrypted amount.
const blend = (values) => join(values.map((v, i) => {
  const others = values.filter((other, j) => j !== i && other.random);
  if (others.length === 0) return v;
  return {
    ...v,
    guess: new Set(),
    thin: new Set(),
    masks: new Set([...v.masks, ...maskWith(v.thin, join(others).salts)]),
    // Two random values added together do not give either one away.
    leaves: new Set([...v.leaves].filter((leaf) => !leaf.random)),
  };
}));

// The one object that stands for a field of a private value, so that a salt
// is recognised wherever it is used. `known` holds the ones made so far.
function leafOf(known, source, path, random) {
  if (!known.has(source)) known.set(source, new Map());
  const paths = known.get(source);
  if (!paths.has(path)) paths.set(path, { source, path, random });
  return paths.get(path);
}

// A private value of a known type, with its struct fields or tuple positions.
// `steady` says that the same code asks for it the same way each time.
function privateValue(source, type, named, leaves, steady = false, path = "", depth = 0) {
  const known = named.get(type?.name) ?? type;
  const entries = depth > 2 ? null : known?.fields ?? known?.items?.map((t, i) => [String(i), t]);
  const random = canBeRandom(type, named);
  const parts = entries && new Map(entries.map(([key, t]) => (
    [key, privateValue(source, t, named, leaves, steady, path ? `${path}.${key}` : key, depth + 1)])));
  const own = parts?.size > 0 ? join([...parts.values()]).leaves : new Set([leafOf(leaves, source, path, random)]);
  return {
    ...NOTHING,
    raw: new Set([source]), deps: new Set([source]), random, parts,
    leaves: own,
    salts: new Set([...own].filter((leaf) => leaf.random)),
    recipe: steady ? `${source}().${path}` : null,
  };
}

function bind(env, pattern, value) {
  if (pattern.name) env.set(pattern.name, value);
  else for (const [key, inner] of pattern.entries) bind(env, inner, value.parts?.get(key) ?? { ...value, parts: null, recipe: null });
}

// Each name a parameter binds, with its type where that is known.
function boundNames(pattern, named, type = pattern.type) {
  if (pattern.name) return [[pattern.name, type]];
  const known = named.get(type?.name) ?? type;
  const typeOf = (key) => known?.items?.[key] ?? known?.fields?.find(([field]) => field === key)?.[1];
  return pattern.entries.flatMap(([key, inner]) => boundNames(inner, named, typeOf(key)));
}

// Walk every circuit and report where private values end up. `program` comes
// from readProgram(). `onSink` gets
// { kind, circuit, root, witness, sure, guess, node, field }, where kind
// "import" is a library handing a value to the contract using it. `onAssert`
// gets (circuit, private values). The result lists the inputs that were followed:
// what callers hand to an exported circuit, or the deployer to the
// constructor. The compiler treats those as private until disclosed. Pure
// circuits are left out, because they cannot touch the ledger. `saltless`
// lists the guessable values whose public hash has only salts that become
// public as well, here or in another circuit: { leaf, salts, circuit }.
// `callerChecks` lists each circuit that decides something by ownPublicKey(),
// with its first such check and the exported circuits that run it:
// { circuit, node, callers }. `trails` lists each code made public that is
// the same whenever the same person calls, with the exported circuits that
// publish it: { witness, circuits, fixed }, where `fixed` names the ledger
// fields mixed in that no call can change.
export function followWitnesses({ program, onSink, onAssert }) {
  const { circuits, types, resolve, library } = program;
  const stack = [];
  const leaves = new Map();
  const published = new Set();
  const publicMasks = new Map();
  const decisions = [];
  const trails = new Map();
  const sealed = new Set();
  const changed = new Set(); // ledger fields that a call may change
  let steps = 0;

  // What only the constructor sets stays the same once the contract is live.
  const change = (field) => {
    if (stack[0].exported && stack[0].name !== "constructor") changed.add(field);
  };

  // The caller picks what ownPublicKey() answers, so nothing may depend on it.
  // Choosing by a ledger entry kept under that key is ordinary bookkeeping.
  // The deployer decides everything in a constructor anyway.
  const decide = (value, node, isAssert) => {
    if (stack[0].name === "constructor") return;
    for (const { salts, looked } of value.callers) {
      if (isAssert || !looked) decisions.push({ salts, node, circuit: stack.at(-1), root: stack[0] });
    }
  };

  const sink = (kind, value, node, field) => {
    const at = { kind, node, field, circuit: stack.at(-1), root: stack[0] };
    for (const witness of value.raw) onSink({ ...at, witness, sure: true });
    for (const witness of value.unsure) if (!value.raw.has(witness)) onSink({ ...at, witness, sure: false });
    for (const witness of value.guess) if (!value.raw.has(witness)) onSink({ ...at, witness, sure: true, guess: true });
    if (kind === "unseen" || kind === "import") return;
    // A contract is deployed once, so the constructor leaves no trail.
    if (at.root.exported && at.root.name !== "constructor") {
      for (const { recipe, witness } of value.codes) {
        if (!trails.has(recipe)) trails.set(recipe, { witness, circuits: new Set() });
        trails.get(recipe).circuits.add(at.root);
      }
    }
    // An input handed back to the caller who supplied it is not public.
    const isPublic = (leaf) => kind !== "return" || typeof leaf.source === "string";
    for (const leaf of value.leaves) if (isPublic(leaf)) published.add(leaf);
    for (const mask of value.masks) if (isPublic(mask.leaf) && !publicMasks.has(mask)) publicMasks.set(mask, at.circuit);
  };

  // One element or field of a value whose parts are not known one by one.
  const narrow = (value, key) => {
    const smaller = (set) => new Set([...set].map((leaf) => (
      value.leaves.has(leaf) ? leafOf(leaves, leaf.source, leaf.path ? `${leaf.path}.${key}` : key, leaf.random) : leaf)));
    return { ...value, leaves: smaller(value.leaves), salts: smaller(value.salts), parts: null, recipe: null };
  };
  const isPublished = ({ source, path }) => [...published].some((leaf) => leaf.source === source
    && (leaf.path === "" || leaf.path === path || path.startsWith(`${leaf.path}.`)));

  const ledgerRoot = (node, env) => {
    let at = node;
    while (at.kind === "member" || at.kind === "method") at = at.object;
    if (at.kind !== "name" || env.has(at.name)) return null;
    const { decls, std } = resolve(stack.at(-1).scope, at.name);
    return decls.find((d) => d.kind === "ledger")?.id ?? ((std ?? at.name) === "kernel" ? "kernel" : null);
  };

  // Code in a file that was not given can publish whatever it is handed.
  const sinkUnseen = (value, node) => sink("unseen", { ...NOTHING, unsure: obscure(value).unsure }, node);
  const isUnseen = (node, env) => {
    let at = node;
    while (at.kind === "member" || at.kind === "method") at = at.object;
    return at.kind === "name" && !env.has(at.name) && resolve(stack.at(-1).scope, at.name).unseen;
  };

  function runBody(block, env) {
    const returned = [];
    run(block, env, returned);
    return returned.length === 1 ? returned[0] : join(returned);
  }

  // Call a circuit or arrow function that is in the source.
  function apply(callee, values) {
    const named = callee.kind !== "arrow";
    if (named && (!callee.params || stack.includes(callee))) return obscure(join(values));
    const env = new Map(named ? [] : callee.env);
    callee.params.forEach((pattern, i) => bind(env, pattern, values[i] ?? NOTHING));
    if (!named) return runBody(callee.body, env);
    stack.push(callee);
    const result = runBody(callee.block, env);
    stack.pop();
    return result;
  }

  function call(node, env) {
    const { decls, std, unseen } = resolve(stack.at(-1).scope, node.name);
    const name = std ?? node.name;
    const candidates = decls.filter((d) => d.kind === "circuit").map((d) => d.circuit);
    if ((name === "map" || name === "fold") && candidates.length === 0 && node.args.length > 1) {
      const [step, ...rest] = node.args;
      const values = rest.map((a) => evaluate(a, env));
      const all = join(values);
      let targets = [];
      if (step.kind === "arrow") targets = [{ ...step, env }];
      else if (step.kind === "name") {
        targets = resolve(stack.at(-1).scope, step.name).decls.filter((d) => d.kind === "circuit").map((d) => d.circuit);
      }
      if (targets.length === 0) {
        if (step.kind === "name" && isUnseen(step, env)) sinkUnseen(all, node);
        return obscure(all);
      }
      const elements = values.map((v) => ({ ...v, parts: null, recipe: null }));
      if (name === "map") return join(targets.map((t) => apply(t, elements)));
      // Fold: run once from the starting value, then again with whatever
      // the first pass put into the running value.
      const [first, ...each] = elements;
      const pass = (running) => ({ ...join([first, ...targets.map((t) => apply(t, [running, ...each]))]), parts: null });
      return pass(pass(first));
    }
    const values = node.args.map((a) => (a.kind === "arrow" ? NOTHING : evaluate(a, env)));
    const all = join(values);
    if (name === "disclose") {
      sink("disclose", all, node);
      return conceal(all);
    }
    if (name === "assert") {
      for (const circuit of new Set(stack)) onAssert(circuit, values[0]?.deps ?? new Set());
      if (values[0]) decide(values[0], node, true);
      return NOTHING;
    }
    const witness = decls.find((d) => d.kind === "witness");
    if (witness) {
      node.witness = witness.id;
      return privateValue(witness.id, types.witnesses.get(witness.id), types.named, leaves, values.length === 0);
    }
    if (candidates.length > 0) {
      const fitting = candidates.filter((c) => c.params?.length === values.length);
      const results = (fitting.length > 0 ? fitting : candidates).map((c) => apply(c, values));
      return results.length === 1 ? results[0] : join(results);
    }
    if (name === "ownPublicKey" && !unseen) return CALLER;
    if (HIDING.has(name)) return asCode(hash(all), all, ONE_FOR_MANY.has(name) ? null : recipeOf(name, values));
    if (BLENDING.has(name)) return obscure(blend(values));
    if (CARRYING.has(name)) return { ...all, recipe: recipeOf(name, values) };
    if (VERIFYING.has(name) && !unseen) return conceal(all);
    if (unseen) sinkUnseen(all, node);
    return unnamed(obscure(all));
  }

  function evaluate(node, env) {
    if ((steps += 1) > MAX_STEPS) throw new Error("the contract is too large to follow");
    switch (node.kind) {
      case "name": {
        if (env.has(node.name)) return env.get(node.name);
        const field = resolve(stack.at(-1).scope, node.name).decls.find((d) => d.kind === "ledger");
        if (!field) return NOTHING;
        if (field.sealed) sealed.add(field.id);
        return { ...NOTHING, recipe: fieldMark(field.id) };
      }
      case "call": return call(node, env);
      case "carry": {
        const items = node.items.map((n) => evaluate(n, env));
        if (node.element) items[0] = narrow(items[0], "*");
        return { ...join(items), recipe: node.cast ? recipeOf("as", items) : null };
      }
      case "number": case "boolean": case "literal":
        return { ...NOTHING, recipe: program.clean.slice(node.start, node.end) };
      case "sequence": return node.items.map((n) => evaluate(n, env)).at(-1);
      case "parts": {
        const items = node.items.map(({ key, value }) => [key, evaluate(value, env)]);
        const known = items.every(([key]) => key !== null);
        const values = items.map(([, v]) => v);
        return { ...join(values, known ? new Map(items) : null), recipe: known ? recipeOf(items.map(([key]) => key).join(), values) : null };
      }
      case "member": {
        const object = evaluate(node.object, env);
        if (ledgerRoot(node, env)) return { ...object, recipe: recipeOf(`.${node.name}`, [object]) };
        // Says which kind of value it is, not whose.
        if (["is_left", "is_some"].includes(node.name)) return unnamed(object.parts?.get(node.name) ?? narrow(object, node.name));
        return object.parts?.get(node.name) ?? { ...narrow(object, node.name), recipe: recipeOf(`.${node.name}`, [object]) };
      }
      case "method": {
        const values = node.args.map((a) => evaluate(a, env));
        const object = evaluate(node.object, env);
        const field = ledgerRoot(node, env);
        if (!field) {
          if (isUnseen(node, env)) sinkUnseen(join(values), node);
          return obscure(join([object, ...values]));
        }
        if (node.name !== "read") change(field);
        for (const value of values) sink("ledger", value, node, field);
        const answer = conceal(join([object, ...values]));
        if (field !== "kernel") return { ...lookedUp(answer), recipe: node.name === "read" ? object.recipe : null };
        // The contract's own address is the same on every call.
        return { ...unnamed(answer), recipe: node.name === "self" ? "kernel.self()" : null };
      }
      case "assign": {
        const value = evaluate(node.value, env);
        const field = ledgerRoot(node.target, env);
        change(field);
        sink("ledger", value, node, field ?? "a ledger field");
        return NOTHING;
      }
      case "conditional": {
        const [test, yes, no] = [node.test, node.yes, node.no].map((n) => evaluate(n, env));
        decide(test, node.test, false);
        return join([test, yes, no]);
      }
      case "binary": {
        const both = blend([evaluate(node.left, env), evaluate(node.right, env)]);
        // A comparison answers yes or no about a value without giving it.
        // Comparing with true or false gives a Boolean straight back.
        const gives = node.left.kind === "boolean" || node.right.kind === "boolean";
        if (!COMPARISONS.has(node.op) || gives) return both;
        // Checking for an empty key does not check who is calling.
        return node.left.empty || node.right.empty ? unnamed(conceal(both)) : conceal(both);
      }
      default: return NOTHING;
    }
  }

  function run(node, env, returned) {
    switch (node.kind) {
      case "block": {
        const inner = new Map(env);
        for (const statement of node.body) run(statement, inner, returned);
        break;
      }
      case "const":
        for (const { pattern, value } of node.bindings) bind(env, pattern, evaluate(value, env));
        break;
      case "if":
        decide(evaluate(node.test, env), node.test, false);
        for (const branch of node.branches) run(branch, env, returned);
        break;
      case "for": {
        const inner = new Map(env);
        bind(inner, node.pattern, { ...join(node.over.map((n) => evaluate(n, env))), parts: null });
        run(node.body, inner, returned);
        break;
      }
      case "return":
        if (node.value) returned.push(evaluate(node.value, env));
        break;
      default: evaluate(node.value, env);
    }
  }

  const unread = [];
  const inputs = [];
  for (const circuit of circuits) {
    if (!circuit.params) { unread.push(circuit); continue; }
    const env = new Map();
    const callable = circuit.exported && !circuit.pure;
    for (const [name, type] of circuit.params.flatMap((p) => boundNames(p, types.named))) {
      if (!callable) { env.set(name, NOTHING); continue; }
      const input = { circuit, name };
      inputs.push(input);
      env.set(name, privateValue(input, type, types.named, leaves));
    }
    stack.length = 0;
    stack.push(circuit);
    try {
      const result = runBody(circuit.block, env);
      if (circuit.exported && circuit.name !== "constructor") sink(library ? "import" : "return", result, circuit.block);
    } catch {
      unread.push(circuit);
    }
  }
  const saltless = [...publicMasks]
    .filter(([{ leaf, salts }]) => !isPublished(leaf) && [...salts].every(isPublished))
    .map(([mask, circuit]) => ({ ...mask, circuit }));
  const callerChecks = new Map();
  for (const { salts, node, circuit, root } of decisions) {
    if (![...salts].every(isPublished)) continue;
    if (!callerChecks.has(circuit)) callerChecks.set(circuit, { circuit, node, callers: new Set() });
    if (root.exported) callerChecks.get(circuit).callers.add(root);
  }
  // Code that was not read, or a contract importing this library, may change
  // any field that is not sealed.
  const allSeen = unread.length === 0 && !library && !changed.has(null);
  const staysFixed = (field) => sealed.has(field) || (allSeen && !changed.has(field));
  const lasting = [...trails].map(([recipe, trail]) => ({ ...trail, fixed: fieldsIn(recipe) }))
    .filter(({ fixed }) => fixed.every(staysFixed));
  return { unread, inputs, saltless, callerChecks: [...callerChecks.values()], trails: lasting };
}
