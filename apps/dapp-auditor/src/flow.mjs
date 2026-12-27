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
]);
// Standard library calls that carry their input through to the result.
const CARRYING = new Set([
  "pad", "some", "none", "left", "right", "slice",
  "degradeToTransient", "upgradeFromTransient", "constructJubjubPoint",
  "jubjubPointX", "jubjubPointY",
]);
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

// Names an import renames, put back to the name used where they are declared:
// `import M prefix K_;` and `import { a as b } from M;`.
function originalNames(code, declared) {
  const prefixes = [...code.matchAll(/\bimport\b[^;]*\bprefix\s+([\w$]+)/g)].map((m) => m[1]);
  const aliases = new Map([...code.matchAll(/\bimport\s*\{([^}]*)\}/g)]
    .flatMap((m) => [...m[1].matchAll(/([\w$]+)\s+as\s+([\w$]+)/g)].map((a) => [a[2], a[1]])));
  return (name) => {
    if (declared.has(name)) return name;
    const prefix = prefixes.find((p) => name.startsWith(p));
    const short = prefix ? name.slice(prefix.length) : name;
    const original = aliases.get(short) ?? aliases.get(name) ?? short;
    return declared.has(original) ? original : name;
  };
}

function tokenize(code) {
  const tokens = [];
  const re = /"[^"\n]*"|0x[0-9a-fA-F]+|\d[\d_]*|[A-Za-z_$][\w$]*|\.\.\.|\.\.|=>|==|!=|<=|>=|&&|\|\||\+=|-=|[^\s]/g;
  for (const m of code.matchAll(re)) tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  return tokens;
}

const isName = (text) => text !== undefined && /^[A-Za-z_$]/.test(text);

class Parser {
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
        this.span(left = { kind: "carry", items: [left] }, start);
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
          : { kind: "carry", items: [node, index] };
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
    if (text === "[") return this.span({ kind: "parts", items: this.parts("]", false) }, start);
    if (/^\d/.test(text)) return this.span({ kind: "number", text }, start);
    if (text[0] === '"') return this.span({ kind: "literal" }, start);
    if (text === "true" || text === "false") return this.span({ kind: "boolean" }, start);
    if (!isName(text)) throw new Error(`cannot read ${text}`);
    if (text === "default" && this.peek() === "<") {
      this.typeArguments();
      return this.span({ kind: "literal" }, start);
    }
    this.skipGenericUse();
    if (this.peek() === "(") return this.span({ kind: "call", name: text, args: this.callArguments() }, start);
    if (this.accept("{")) return this.span({ kind: "parts", items: this.parts("}", true) }, start);
    return this.span({ kind: "name", name: text }, start);
  }
}

// Find every circuit (and the constructor) in the prepared source.
export function findCircuits(code, declaredNames = []) {
  const tokens = tokenize(code);
  const original = originalNames(code, new Set([
    ...declaredNames, ...[...code.matchAll(/\bcircuit\s+([\w$]+)/g)].map((m) => m[1]),
  ]));
  for (const token of tokens) if (isName(token.text)) token.text = original(token.text);
  const exportedByList = new Set();
  for (const m of code.matchAll(/\bexport\s*\{([^}]*)\}/g)) {
    for (const name of m[1].split(",")) exportedByList.add(name.trim());
  }
  const circuits = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const { text } = tokens[i];
    if (text === "{") depth += 1;
    else if (text === "}") depth -= 1;
    const isConstructor = text === "constructor" && tokens[i + 1]?.text === "(";
    if (!isConstructor && !(text === "circuit" && isName(tokens[i + 1]?.text))) continue;
    const name = isConstructor ? "constructor" : tokens[i + 1].text;
    const marked = tokens[i - 1]?.text === "export" || (tokens[i - 1]?.text === "pure" && tokens[i - 2]?.text === "export");
    let open = i;
    while (open < tokens.length && tokens[open].text !== "(") open += 1;
    for (let level = 0; open < tokens.length; open += 1) { // past the parameters
      if (tokens[open].text === "(") level += 1;
      else if (tokens[open].text === ")" && (level -= 1) === 0) break;
    }
    while (open < tokens.length && tokens[open].text !== "{" && tokens[open].text !== ";") open += 1;
    if (tokens[open]?.text !== "{") continue; // a declaration without a body
    let close = open;
    for (let level = 0; close < tokens.length; close += 1) {
      if (tokens[close].text === "{") level += 1;
      else if (tokens[close].text === "}" && (level -= 1) === 0) break;
    }
    const circuit = {
      name,
      // Only a top-level export is callable from outside the contract.
      exported: depth === 0 && (marked || exportedByList.has(name)),
      pure: tokens[i - 1]?.text === "pure",
      start: tokens[open].start,
      end: tokens[Math.min(close, tokens.length - 1)].end,
      params: null,
      block: null,
    };
    try {
      const parser = new Parser(tokens, i + (isConstructor ? 1 : 2));
      if (parser.peek() === "<") parser.typeArguments();
      circuit.params = parser.parameters();
      if (parser.accept(":")) parser.type();
      circuit.block = parser.block();
    } catch {
      circuit.params = null; // reported as not followed
    }
    circuits.push(circuit);
    i = close;
  }
  return circuits;
}

// The types the source declares: structs, enums, aliases and what each witness
// returns. A generic or unreadable declaration is left out, so it is unknown.
export function findTypes(code) {
  const tokens = tokenize(code);
  const types = { named: new Map(), witnesses: new Map() };
  for (let i = 0; i < tokens.length; i += 1) {
    const { text } = tokens[i];
    if (!["struct", "enum", "type", "witness"].includes(text) || !isName(tokens[i + 1]?.text)) continue;
    const parser = new Parser(tokens, i + 1);
    try {
      const name = parser.name();
      if (text === "witness") {
        parser.parameters();
        parser.expect(":");
        types.witnesses.set(name, parser.type());
      } else if (text === "enum") types.named.set(name, { name: "Boolean", args: [] });
      else if (text === "type") {
        parser.expect("=");
        types.named.set(name, parser.type());
      } else {
        const fields = [];
        parser.expect("{");
        while (!parser.accept("}")) {
          const field = parser.name();
          parser.expect(":");
          fields.push([field, parser.type()]);
          if (parser.peek() !== "}" && !parser.accept(";")) parser.expect(",");
        }
        types.named.set(name, { fields });
      }
    } catch { /* unknown */ }
  }
  return types;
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
const NOTHING = { raw: new Set(), unsure: new Set(), deps: new Set(), guess: new Set(), random: false, parts: null };
function join(values, parts = null) {
  const merge = (key) => new Set(values.flatMap((v) => [...v[key]]));
  return { raw: merge("raw"), unsure: merge("unsure"), deps: merge("deps"), guess: merge("guess"), random: values.some((v) => v.random), parts };
}
const conceal = (value) => ({ ...NOTHING, deps: value.deps });
// Unseen code may or may not cover a guessable hash with the random value
// that came along, so that is unsure as well.
const obscure = (value) => ({
  ...value,
  raw: new Set(),
  unsure: new Set([...value.raw, ...value.unsure, ...(value.random ? value.guess : [])]),
  guess: value.random ? new Set() : value.guess,
  parts: null,
});
// A hash protects what goes in only if part of it cannot be guessed.
const hash = (value) => (value.random || value.unsure.size > 0
  ? { ...conceal(value), random: true }
  : { ...conceal(value), guess: new Set([...value.raw, ...value.guess]) });
// Adding a private random value to a hash covers it, as in an encrypted amount.
const blend = (values) => join(values.map((v, i) => (
  values.some((other, j) => j !== i && other.random) ? { ...v, guess: new Set() } : v)));

// A private value of a known type, with its struct fields or tuple positions.
function privateValue(source, type, named, depth = 0) {
  const known = named.get(type?.name) ?? type;
  const entries = depth > 2 ? null : known?.fields ?? known?.items?.map((t, i) => [String(i), t]);
  return {
    raw: new Set([source]), unsure: new Set(), deps: new Set([source]), guess: new Set(),
    random: canBeRandom(type, named),
    parts: entries ? new Map(entries.map(([key, t]) => [key, privateValue(source, t, named, depth + 1)])) : null,
  };
}

function bind(env, pattern, value) {
  if (pattern.name) env.set(pattern.name, value);
  else for (const [key, inner] of pattern.entries) bind(env, inner, value.parts?.get(key) ?? { ...value, parts: null });
}

// Each name a parameter binds, with its type where that is known.
function boundNames(pattern, named, type = pattern.type) {
  if (pattern.name) return [[pattern.name, type]];
  const known = named.get(type?.name) ?? type;
  const typeOf = (key) => known?.items?.[key] ?? known?.fields?.find(([field]) => field === key)?.[1];
  return pattern.entries.flatMap(([key, inner]) => boundNames(inner, named, typeOf(key)));
}

// Walk every circuit and report where private values end up. `onSink` gets
// { kind, circuit, root, witness, sure, guess, node, field } and `onAssert`
// gets (circuit, private values). The result lists the inputs that were followed:
// what callers hand to an exported circuit, or the deployer to the
// constructor. The compiler treats those as private until disclosed. Pure
// circuits are left out, because they cannot touch the ledger.
export function followWitnesses({ circuits, witnesses, ledgerFields, types, onSink, onAssert }) {
  const witnessNames = new Set(witnesses);
  const ledger = new Set([...ledgerFields, "kernel"]);
  const stack = [];
  let steps = 0;

  const sink = (kind, value, node, field) => {
    const at = { kind, node, field, circuit: stack.at(-1), root: stack[0] };
    for (const witness of value.raw) onSink({ ...at, witness, sure: true });
    for (const witness of value.unsure) if (!value.raw.has(witness)) onSink({ ...at, witness, sure: false });
    for (const witness of value.guess) if (!value.raw.has(witness)) onSink({ ...at, witness, sure: true, guess: true });
  };

  const ledgerRoot = (node, env) => {
    let at = node;
    while (at.kind === "member" || at.kind === "method") at = at.object;
    return at.kind === "name" && ledger.has(at.name) && !env.has(at.name) ? at.name : null;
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
    const { name } = node;
    const candidates = circuits.filter((c) => c.name === name && name !== "constructor");
    if ((name === "map" || name === "fold") && candidates.length === 0 && node.args.length > 1) {
      const [step, ...rest] = node.args;
      const values = rest.map((a) => evaluate(a, env));
      const all = join(values);
      let targets = [];
      if (step.kind === "arrow") targets = [{ ...step, env }];
      else if (step.kind === "name") targets = circuits.filter((c) => c.name === step.name);
      if (targets.length === 0) return obscure(all);
      const elements = values.map((v) => ({ ...v, parts: null }));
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
      return NOTHING;
    }
    if (witnessNames.has(name)) return privateValue(name, types.witnesses.get(name), types.named);
    if (candidates.length > 0) {
      const fitting = candidates.filter((c) => c.params?.length === values.length);
      const results = (fitting.length > 0 ? fitting : candidates).map((c) => apply(c, values));
      return results.length === 1 ? results[0] : join(results);
    }
    if (HIDING.has(name)) return hash(all);
    if (BLENDING.has(name)) return obscure(blend(values));
    if (CARRYING.has(name)) return all;
    return obscure(all);
  }

  function evaluate(node, env) {
    if ((steps += 1) > MAX_STEPS) throw new Error("the contract is too large to follow");
    switch (node.kind) {
      case "name": return env.get(node.name) ?? NOTHING;
      case "call": return call(node, env);
      case "carry": return join(node.items.map((n) => evaluate(n, env)));
      case "sequence": return node.items.map((n) => evaluate(n, env)).at(-1);
      case "parts": {
        const items = node.items.map(({ key, value }) => [key, evaluate(value, env)]);
        const known = items.every(([key]) => key !== null);
        return join(items.map(([, v]) => v), known ? new Map(items) : null);
      }
      case "member": {
        if (ledgerRoot(node, env)) return evaluate(node.object, env);
        const object = evaluate(node.object, env);
        return object.parts?.get(node.name) ?? { ...object, parts: null };
      }
      case "method": {
        const values = node.args.map((a) => evaluate(a, env));
        const object = evaluate(node.object, env);
        const field = ledgerRoot(node, env);
        if (!field) return obscure(join([object, ...values]));
        for (const value of values) sink("ledger", value, node, field);
        return conceal(join([object, ...values]));
      }
      case "assign": {
        const value = evaluate(node.value, env);
        sink("ledger", value, node, ledgerRoot(node.target, env) ?? "a ledger field");
        return NOTHING;
      }
      case "conditional": {
        const [test, yes, no] = [node.test, node.yes, node.no].map((n) => evaluate(n, env));
        return join([test, yes, no]);
      }
      case "binary": {
        const both = blend([evaluate(node.left, env), evaluate(node.right, env)]);
        // A comparison answers yes or no about a value without giving it.
        // Comparing with true or false gives a Boolean straight back.
        const gives = node.left.kind === "boolean" || node.right.kind === "boolean";
        return COMPARISONS.has(node.op) && !gives ? conceal(both) : both;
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
        evaluate(node.test, env);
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
    const callable = circuit.name === "constructor" || (circuit.exported && !circuit.pure);
    for (const [name, type] of circuit.params.flatMap((p) => boundNames(p, types.named))) {
      if (!callable) { env.set(name, NOTHING); continue; }
      const input = { circuit, name };
      inputs.push(input);
      env.set(name, privateValue(input, type, types.named));
    }
    stack.length = 0;
    stack.push(circuit);
    try {
      const result = runBody(circuit.block, env);
      if (circuit.exported) sink("return", result, circuit.block);
    } catch {
      unread.push(circuit);
    }
  }
  return { unread, inputs };
}
