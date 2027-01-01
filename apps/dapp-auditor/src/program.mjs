// Reads a contract and the files it imports into one program.
//
// Compact finds a name through scopes: the contract itself, the modules in
// it, and the files it imports, each with its own names. Two files may both
// have a `mint` circuit, so names are looked up from the place that uses
// them, following `import`, `prefix`, `as` and `export { ... }`. An import
// whose file was not given is remembered, so that private values handed to
// it are never called private.

import { Parser, isName, prepareSource, tokenize } from "./flow.mjs";

const STANDARD = new Set(["CompactStandardLibrary", "std"]);
const unique = (items) => [...new Set(items)];

// --- Files ---

function normalize(path) {
  const parts = [];
  for (const part of path.split(/[\\/]/)) {
    if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
  }
  return parts.join("/");
}
const baseName = (path) => path.split(/[\\/]/).at(-1);
const folderOf = (path) => path.slice(0, path.length - baseName(path).length);

// The file an import names: relative to the importing file, or else the only
// file with that name. Two or more with the same name are left unseen, so the
// wrong one is never read.
function findFile(files, target, from) {
  const wanted = target.endsWith(".compact") ? target : `${target}.compact`;
  const exact = files.find((f) => normalize(f.path) === normalize(folderOf(from) + wanted));
  if (exact) return exact;
  const named = files.filter((f) => baseName(f.path) === baseName(wanted));
  return named.length === 1 ? named[0] : null;
}

// Comments out, and each `include "file";` replaced by that file's text.
function expand(source, path, files, filesRead, open = []) {
  const { clean, code } = prepareSource(source);
  let text = "";
  let from = 0;
  for (const m of code.matchAll(/\binclude\s*"([^"]*)"\s*;/g)) {
    const target = clean.slice(m.index, m.index + m[0].length).match(/"([^"]*)"/)[1];
    const file = findFile(files, target, path);
    if (!file || open.includes(file)) continue;
    filesRead.push(file.path);
    text += `${clean.slice(from, m.index)}\n${expand(file.source, file.path, files, filesRead, [...open, file])}\n`;
    from = m.index + m[0].length;
  }
  return text + clean.slice(from);
}

// --- Scopes ---

const newScope = (parent, module) => ({ parent, module, decls: new Map(), imports: [], exportList: new Set() });

function declare(scope, decl) {
  if (!scope.decls.has(decl.name)) scope.decls.set(decl.name, []);
  scope.decls.get(decl.name).push({ ...decl, id: decl.name, scope });
  return scope.decls.get(decl.name).at(-1);
}

function readImport(tokens, at, textOf) {
  const found = { names: null, prefix: "", target: null, quoted: false };
  let i = at + 1;
  if (tokens[i]?.text === "{") {
    found.names = new Map();
    for (i += 1; i < tokens.length && tokens[i].text !== "}"; i += 1) {
      if (!isName(tokens[i].text)) continue;
      const original = tokens[i].text;
      if (tokens[i + 1]?.text === "as" && isName(tokens[i + 2]?.text)) i += 2;
      found.names.set(tokens[i].text, original);
    }
    i += 1;
    if (tokens[i]?.text === "from") i += 1;
  }
  const target = tokens[i];
  if (!target || !(isName(target.text) || target.text[0] === '"')) return null;
  found.quoted = target.text[0] === '"';
  found.target = found.quoted ? textOf(target).slice(1, -1) : target.text;
  for (; i < tokens.length && tokens[i].text !== ";"; i += 1) {
    if (tokens[i].text === "prefix" && isName(tokens[i + 1]?.text)) found.prefix = tokens[i + 1].text;
  }
  return found;
}

// Read a circuit or constructor that starts at token `at`.
function readCircuit(tokens, at) {
  const isConstructor = tokens[at].text === "constructor";
  let open = at;
  while (open < tokens.length && tokens[open].text !== "(") open += 1;
  for (let level = 0; open < tokens.length; open += 1) { // past the parameters
    if (tokens[open].text === "(") level += 1;
    else if (tokens[open].text === ")" && (level -= 1) === 0) break;
  }
  while (open < tokens.length && tokens[open].text !== "{" && tokens[open].text !== ";") open += 1;
  if (tokens[open]?.text !== "{") return null; // a declaration without a body
  let close = open;
  for (let level = 0; close < tokens.length; close += 1) {
    if (tokens[close].text === "{") level += 1;
    else if (tokens[close].text === "}" && (level -= 1) === 0) break;
  }
  const circuit = {
    name: isConstructor ? "constructor" : tokens[at + 1].text,
    exported: isConstructor,
    pure: tokens[at - 1]?.text === "pure",
    start: tokens[open].start,
    end: tokens[Math.min(close, tokens.length - 1)].end,
    params: null,
    block: null,
    calls: new Set(),
    uses: new Set(),
  };
  for (let i = open; i < Math.min(close, tokens.length); i += 1) {
    if (isName(tokens[i].text) && ["(", "<"].includes(tokens[i + 1]?.text) && tokens[i - 1].text !== ".") circuit.calls.add(tokens[i].text);
  }
  try {
    const parser = new Parser(tokens, at + (isConstructor ? 1 : 2));
    if (parser.peek() === "<") parser.typeArguments();
    circuit.params = parser.parameters();
    if (parser.accept(":")) parser.type();
    circuit.block = parser.block();
  } catch {
    circuit.params = null; // reported as not followed
  }
  return { circuit, close };
}

// The type a declaration gives, or undefined where it cannot be read.
function readType(kind, tokens, at) {
  const parser = new Parser(tokens, at + 2);
  try {
    if (kind === "witness") {
      parser.parameters();
      parser.expect(":");
      return parser.type();
    }
    if (kind === "enum") return { name: "Boolean", args: [] };
    if (kind === "type") {
      parser.expect("=");
      return parser.type();
    }
    const fields = [];
    parser.expect("{");
    while (!parser.accept("}")) {
      const field = parser.name();
      parser.expect(":");
      fields.push([field, parser.type()]);
      if (parser.peek() !== "}" && !parser.accept(";")) parser.expect(",");
    }
    return { fields };
  } catch {
    return undefined;
  }
}

function scan(unit, circuits) {
  const { tokens, textOf } = unit;
  const nested = [];
  let scope = unit.root;
  for (let i = 0; i < tokens.length; i += 1) {
    const { text } = tokens[i];
    const next = tokens[i + 1]?.text;
    if (text === "{") nested.push(scope);
    else if (text === "}") scope = nested.pop() ?? unit.root;
    let first = i - 1;
    while (["sealed", "pure", "new"].includes(tokens[first]?.text)) first -= 1;
    const exported = tokens[first]?.text === "export";
    if (text === "export" && next === "{") {
      for (i += 2; i < tokens.length && tokens[i].text !== "}"; i += 1) if (isName(tokens[i].text)) scope.exportList.add(tokens[i].text);
    } else if (text === "import") {
      const found = readImport(tokens, i, textOf);
      if (!found) continue;
      scope.imports.push(found);
      while (i < tokens.length && tokens[i].text !== ";") i += 1;
    } else if (text === "include" && next?.[0] === '"') {
      scope.imports.push({ names: null, prefix: "", target: textOf(tokens[i + 1]).slice(1, -1), missing: true });
    } else if (text === "module" && isName(next)) {
      let open = i + 2;
      while (open < tokens.length && tokens[open].text !== "{") open += 1;
      const inner = newScope(scope, next);
      declare(scope, { kind: "module", name: next, exported, inner });
      nested.push(scope);
      scope = inner;
      i = open;
    } else if ((text === "circuit" && isName(next)) || (text === "constructor" && next === "(")) {
      const read = readCircuit(tokens, i);
      if (!read) continue;
      const { circuit, close } = read;
      circuit.scope = scope;
      circuits.push(circuit);
      if (text === "circuit") circuit.decl = declare(scope, { kind: "circuit", name: next, exported, circuit });
      i = close;
    } else if (text === "ledger" && isName(next) && tokens[i + 2]?.text === ":") {
      declare(scope, { kind: "ledger", name: next, exported, sealed: tokens[i - 1]?.text === "sealed" });
    } else if (text === "witness" && isName(next) && ["(", "<"].includes(tokens[i + 2]?.text)) {
      declare(scope, { kind: "witness", name: next, exported, type: readType(text, tokens, i) });
    } else if (["struct", "enum", "type"].includes(text) && isName(next)) {
      declare(scope, { kind: "type", name: next, exported, type: readType(text, tokens, i) });
    }
  }
}

// --- Names ---

// What an import calls `name` in the module it brings in, or null if `name`
// cannot come from it.
function nameInside({ names, prefix }, name) {
  if (!name.startsWith(prefix)) return null;
  const short = name.slice(prefix.length);
  return names ? names.get(short) ?? null : short;
}

// What `name` means where `scope` uses it: the declarations it can be, the
// standard library name behind a prefix or rename, and whether it may come
// from a file that was not given.
function resolve(scope, name, depth = 0) {
  let std;
  let unseen = false;
  for (let at = scope; at && depth < 30; at = at.parent) {
    const decls = [...(at.decls.get(name) ?? [])];
    for (const found of at.imports) {
      const inside = nameInside(found, name);
      if (inside === null) continue;
      if (found.std) std ??= inside === name ? undefined : inside;
      else if (!found.module) unseen = true;
      else decls.push(...exportsOf(found.module, inside, depth + 1));
    }
    if (decls.length > 0) return { decls: unique(decls), std: undefined, unseen: false };
  }
  return { decls: [], std, unseen };
}
function exportsOf(scope, name, depth) {
  const listed = scope.exportList.has(name) ? resolve(scope, name, depth).decls : [];
  return unique([...(scope.decls.get(name) ?? []).filter((d) => d.exported), ...listed]);
}

// A name used in more than one place gets its module in front: Token.mint.
function giveIds(decls) {
  const byName = new Map();
  for (const decl of decls) byName.set(decl.name, unique([...(byName.get(decl.name) ?? []), decl.scope]));
  const taken = new Map();
  for (const decl of decls) {
    if (byName.get(decl.name).length < 2 || !decl.scope.module) continue;
    const id = `${decl.scope.module}.${decl.name}`;
    if (!taken.has(id)) taken.set(id, []);
    const scopes = taken.get(id);
    if (!scopes.includes(decl.scope)) scopes.push(decl.scope);
    const nth = scopes.indexOf(decl.scope) + 1;
    decl.id = nth > 1 ? `${id} (${nth})` : id;
  }
}

// The contract and every file it imports, directly or through another file.
export function readProgram(source, { files = [], path = "" } = {}) {
  const others = files.filter((f) => path === "" || normalize(f.path) !== normalize(path));
  const filesRead = [];
  const circuits = [];
  const unseenImports = [];
  const units = [];
  let clean = "";

  const load = (text, from) => {
    const offset = clean.length;
    clean += `${expand(text, from, others, filesRead)}\n`;
    const tokens = tokenize(prepareSource(clean.slice(offset)).code)
      .map((t) => ({ text: t.text, start: t.start + offset, end: t.end + offset }));
    const unit = { path: from, root: newScope(null, null), tokens, textOf: (t) => clean.slice(t.start, t.end) };
    units.push(unit);
    scan(unit, circuits);
    return unit;
  };
  const scopesIn = (scope) => [scope, ...[...scope.decls.values()].flat().filter((d) => d.kind === "module").flatMap((d) => scopesIn(d.inner))];
  const localModule = (scope, name) => {
    for (let at = scope; at; at = at.parent) {
      const found = at.decls.get(name)?.find((d) => d.kind === "module");
      if (found) return found.inner;
    }
    return null;
  };

  load(source, path);
  for (let i = 0; i < units.length; i += 1) { // grows while files are found
    for (const scope of scopesIn(units[i].root)) {
      for (const found of scope.imports) {
        if (!found.missing && STANDARD.has(found.target)) { found.std = true; continue; }
        if (!found.missing && !found.quoted) found.module = localModule(scope, found.target);
        if (!found.missing && !found.module) {
          const file = findFile(others, found.target, units[i].path);
          if (file) {
            const unit = units.find((u, n) => n > 0 && u.path === file.path) ?? load(file.source, file.path);
            const modules = [...unit.root.decls.values()].flat().filter((d) => d.kind === "module");
            // Compact wants exactly one module in an imported file.
            found.module = modules.length === 1 ? modules[0].inner : null;
            if (found.module) filesRead.push(file.path);
          }
        }
        if (!found.module) unseenImports.push(found.target);
      }
    }
  }

  const decls = units.flatMap((u) => scopesIn(u.root)).flatMap((s) => [...s.decls.values()].flat());
  const values = decls.filter((d) => ["circuit", "witness", "ledger"].includes(d.kind));
  const typeDecls = decls.filter((d) => d.kind === "type");
  giveIds(values);
  giveIds(typeDecls);

  // Types refer to each other by id from here on.
  const qualify = (type, scope) => {
    if (!type) return type;
    if (type.items) return { items: type.items.map((t) => qualify(t, scope)) };
    if (type.fields) return { fields: type.fields.map(([key, t]) => [key, qualify(t, scope)]) };
    const { decls: found, std } = resolve(scope, type.name);
    return { name: found.find((d) => d.kind === "type")?.id ?? std ?? type.name, args: type.args.map((t) => (typeof t === "string" ? t : qualify(t, scope))) };
  };
  const types = { named: new Map(), witnesses: new Map() };
  for (const d of typeDecls) if (d.type) types.named.set(d.id, qualify(d.type, d.scope));
  for (const d of values) if (d.kind === "witness" && d.type) types.witnesses.set(d.id, qualify(d.type, d.scope));

  // Only what the contract itself exports can be called from outside. A file
  // made to be imported is read as if a contract exported all it offers.
  const contract = units[0].root;
  const library = isLibrary(contract, circuits.filter((c) => c.scope === contract));
  const callable = new Set((library ? modulesIn(contract) : [contract]).flatMap((scope) => [
    ...[...scope.decls.values()].flat().filter((d) => d.exported),
    ...[...scope.exportList].flatMap((name) => resolve(scope, name).decls),
  ]));
  const qualifyPattern = (pattern, scope) => (pattern.type ? { ...pattern, type: qualify(pattern.type, scope) } : pattern);
  for (const circuit of circuits) {
    circuit.name = circuit.decl?.id ?? circuit.name;
    circuit.exported ||= callable.has(circuit.decl);
    circuit.params &&= circuit.params.map((p) => qualifyPattern(p, circuit.scope));
    for (const name of circuit.calls) {
      for (const d of resolve(circuit.scope, name).decls) if (d.kind === "witness") circuit.uses.add(d.id);
    }
  }

  const idsOf = (kind) => unique(values.filter((d) => d.kind === kind).map((d) => d.id));
  return {
    clean,
    code: prepareSource(clean).code,
    circuits,
    witnesses: idsOf("witness"),
    ledgerFields: idsOf("ledger"),
    types,
    resolve,
    library,
    unseenImports: unique(unseenImports),
    filesRead: unique(filesRead),
  };
}

const modulesIn = (root) => [...root.decls.values()].flat().filter((d) => d.kind === "module").map((d) => d.inner);

// A file made to be imported holds modules and, outside them, nothing that
// could make it a contract.
function isLibrary(root, ownCircuits) {
  return modulesIn(root).length > 0 && ownCircuits.length === 0 && root.exportList.size === 0
    && ![...root.decls.values()].flat().some((d) => ["ledger", "witness"].includes(d.kind));
}

function outline(source) {
  const unit = { root: newScope(null, null), tokens: tokenize(prepareSource(source).code), textOf: () => '""' };
  const circuits = [];
  scan(unit, circuits);
  return { unit, circuits };
}

// The files made to be imported, such as OpenZeppelin's.
export function findLibraries(files) {
  return files.filter(({ source }) => {
    const { unit, circuits } = outline(source);
    return isLibrary(unit.root, circuits.filter((c) => c.scope === unit.root));
  });
}

// The files that are contracts: those with circuits or public data outside
// any module, which is what an imported file cannot have.
export function findContracts(files) {
  return files.filter(({ source }) => {
    const { unit, circuits } = outline(source);
    return unit.root.imports.length + circuits.length > 0
      && ([...unit.root.decls.values()].flat().some((d) => ["circuit", "ledger"].includes(d.kind) && d.exported)
        || unit.root.exportList.size > 0 || circuits.some((c) => c.name === "constructor"));
  });
}
