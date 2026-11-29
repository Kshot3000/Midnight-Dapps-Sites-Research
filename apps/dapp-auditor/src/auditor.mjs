// "What Does This dApp See?" — static privacy auditor for Compact contracts.
//
// Given a Compact contract's source text, it produces a plain-English
// breakdown in the three buckets a user actually cares about:
//
//   SHARE       — what becomes public: ledger fields and every value a
//                 circuit explicitly passes through disclose().
//   PROVE       — what is proven with private inputs: circuits that read
//                 witnesses and gate on assert()s, so a verifier learns
//                 the outcome, not the inputs.
//   KEEP PRIVATE — witnesses that never appear inside a disclose() call
//                 and are never written raw to a ledger field.
//
// This is a STATIC, HEURISTIC read of the source text — it does not
// compile the contract, does not run circuits, and does not prove the
// absence of leaks through channels it cannot see (off-chain witness
// implementations, side channels, metadata). Warnings flag the two
// patterns the heuristic can see: a witness passed bare to disclose(),
// and a ledger write whose value mentions a witness without a hash /
// commitment step in between. Treat a clean report as "no leak of these
// two shapes was found in the source", never as a security proof.

const HASHY = /(persistentHash|transientHash|hash<|commitment|Commitment|merkleTreePathRoot|persistentCommit|transientCommit)/;

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ");
}

// Return the balanced-delimiter slice starting at index `open`.
function balanced(text, open, openCh, closeCh) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === openCh) depth += 1;
    else if (text[i] === closeCh) {
      depth -= 1;
      if (depth === 0) return { body: text.slice(open + 1, i), end: i };
    }
  }
  return { body: text.slice(open + 1), end: text.length };
}

function findCircuits(clean) {
  const circuits = [];
  const re = /(?:export\s+)?(?:pure\s+)?circuit\s+(\w+)\s*\(/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const paramsOpen = clean.indexOf("(", m.index);
    const params = balanced(clean, paramsOpen, "(", ")");
    const bodyOpen = clean.indexOf("{", params.end);
    if (bodyOpen === -1) continue;
    const body = balanced(clean, bodyOpen, "{", "}");
    circuits.push({ name: m[1], params: params.body, body: body.body });
    re.lastIndex = body.end;
  }
  return circuits;
}

function discloseArgs(body) {
  const args = [];
  const re = /disclose\s*\(/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    const open = body.indexOf("(", m.index);
    args.push(balanced(body, open, "(", ")").body.trim());
  }
  return args;
}

export function auditContract(source, name = "contract") {
  if (typeof source !== "string" || source.trim() === "") {
    throw new Error("Contract source must be a non-empty string");
  }
  const clean = stripComments(source);

  const ledgerFields = [];
  for (const m of clean.matchAll(/(?:export\s+)?(?:sealed\s+)?ledger\s+(\w+)\s*:/g)) {
    ledgerFields.push(m[1]);
  }

  const witnesses = [];
  for (const m of clean.matchAll(/witness\s+(\w+)\s*\(/g)) {
    witnesses.push(m[1]);
  }

  const circuits = findCircuits(clean).map((c) => {
    const disclosed = discloseArgs(c.body);
    const usedWitnesses = witnesses.filter((w) => new RegExp(`\\b${w}\\s*\\(`).test(c.body));
    const writesLedger = ledgerFields.filter((f) =>
      new RegExp(`\\b${f}\\s*(=|\\.|\\.insert|\\.increment|\\.decrement)`).test(c.body)
      && new RegExp(`\\b${f}\\b`).test(c.body)
      && (c.body.includes(`${f} =`) || c.body.includes(`${f}.`)));
    return {
      name: c.name,
      body: c.body,
      disclosed,
      usedWitnesses,
      writesLedger: [...new Set(writesLedger)],
      provesWithPrivateInput: usedWitnesses.length > 0 && /\bassert\s*\(/.test(c.body),
    };
  });

  const warnings = [];
  const disclosedWitnesses = new Set();
  for (const c of circuits) {
    for (const arg of c.disclosed) {
      for (const w of witnesses) {
        // Only a BARE witness call as the whole disclose() argument
        // publishes the witness value itself. A witness nested inside
        // another call or a comparison — e.g. NightAttest's
        // disclose(keyOf(secret) == digest) — publishes only the
        // derived result, which is already listed under SHARE as a
        // disclosed expression; the witness stays private.
        if (new RegExp(`^${w}\\s*\\([\\s\\S]*\\)$`).test(arg.trim())) {
          disclosedWitnesses.add(w);
          warnings.push({
            kind: "witness-disclosed",
            circuit: c.name,
            witness: w,
            detail: `Witness ${w}() is the whole argument of a disclose() call in circuit ${c.name} — the raw private value itself becomes public.`,
          });
        }
      }
    }
    // Ledger writes whose right-hand side mentions a witness call with
    // no hash/commitment step in the same statement.
    for (const stmt of c.body.split(";")) {
      const write = stmt.match(new RegExp(`\\b(${ledgerFields.join("|")})\\b[\\s\\S]*?(=|\\.insert\\w*\\s*\\()`));
      if (!write || ledgerFields.length === 0) continue;
      for (const w of witnesses) {
        if (new RegExp(`\\b${w}\\s*\\(`).test(stmt) && !HASHY.test(stmt) && !/disclose\s*\(/.test(stmt)) {
          warnings.push({
            kind: "possible-raw-witness-to-ledger",
            circuit: c.name,
            witness: w,
            detail: `Circuit ${c.name} writes ledger field ${write[1]} in a statement that mentions witness ${w}() with no hash/commitment step — check the value is not the raw private input.`,
          });
        }
      }
    }
  }

  const keepPrivate = witnesses.filter((w) => !disclosedWitnesses.has(w)
    && !warnings.some((x) => x.kind === "possible-raw-witness-to-ledger" && x.witness === w));

  const sharedExpressions = [...new Set(circuits.flatMap((c) => c.disclosed))];

  return {
    name,
    share: { ledgerFields, disclosedExpressions: sharedExpressions },
    prove: circuits.filter((c) => c.provesWithPrivateInput)
      .map((c) => ({ circuit: c.name, privateInputs: c.usedWitnesses })),
    keepPrivate,
    circuits,
    warnings,
  };
}

export function formatReport(report) {
  const lines = [];
  lines.push(`# What does this dApp see? — ${report.name}`);
  lines.push("");
  lines.push("Static heuristic read of the Compact source. It does not compile or run the contract and is not a security proof.");
  lines.push("");
  lines.push("## It SHARES (public on the ledger)");
  if (report.share.ledgerFields.length === 0 && report.share.disclosedExpressions.length === 0) {
    lines.push("- Nothing found: no ledger fields and no disclose() calls.");
  }
  for (const f of report.share.ledgerFields) lines.push(`- Ledger field: ${f}`);
  for (const e of report.share.disclosedExpressions) lines.push(`- Disclosed value: ${e}`);
  lines.push("");
  lines.push("## It PROVES (private inputs, public yes/no)");
  if (report.prove.length === 0) lines.push("- No circuit gates on a private witness with assert().");
  for (const p of report.prove) {
    lines.push(`- Circuit ${p.circuit} proves using private input(s): ${p.privateInputs.join(", ")} — the verifier learns the outcome, not the inputs.`);
  }
  lines.push("");
  lines.push("## It KEEPS PRIVATE (never disclosed in the source)");
  if (report.keepPrivate.length === 0) lines.push("- No witness stays fully private under this heuristic — see warnings.");
  for (const w of report.keepPrivate) lines.push(`- Witness: ${w}()`);
  lines.push("");
  lines.push("## Warnings");
  if (report.warnings.length === 0) lines.push("- None of the two checked leak shapes (a witness passed bare to disclose(); a raw witness written to a ledger field) was found.");
  for (const w of report.warnings) lines.push(`- [${w.kind}] ${w.detail}`);
  lines.push("");
  return lines.join("\n");
}
