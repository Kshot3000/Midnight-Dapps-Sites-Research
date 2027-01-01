# "What Does This dApp See?" — privacy auditor (CLAUDE-AUDIT-1 core + CLAUDE-AUDIT-2 UI)

Backlog idea #7. Paste in a Compact contract's source and get a
plain-English breakdown in the three buckets a user actually cares
about:

- **SHARE** — what becomes public: the contract's ledger fields, plus
  every value a circuit explicitly passes through `disclose()`.
  Inputs that callers hand to an exported circuit (or the deployer to the
  constructor) are followed too, and each one that gets to `disclose()`
  or the ledger with no hash, commitment or comparison on the way is
  named. Many inputs are public on purpose, so these are listed here and
  counted in the summary line, not raised as warnings.
  A hash of one witness and nothing that changes between calls is named here
  too, with the circuits that publish it ("Same code every time"). It hides
  the witness, but if that is a person's secret key, anyone can see which
  calls are theirs. That is often on purpose, such as a nullifier that stops
  a second vote, so it is not a warning.
- **PROVE** — circuits with an `assert()` that depends on a private
  input. It does not judge what the check means.
- **KEEP PRIVATE** — witnesses whose value was followed through the
  source and not seen reaching `disclose()`, the ledger or a returned
  result unprotected, and circuit inputs not seen reaching `disclose()`
  or the ledger that way. An input that is only returned to the caller
  who supplied it is not counted as public.

Plus **warnings** where a private value does get there with no hash,
commitment or comparison on the way:

- `witness-disclosed` — it reaches `disclose()`, directly or through a
  local variable, tuple, struct, arithmetic, cast or helper circuit.
- `possible-raw-witness-to-ledger` and `witness-returned` — it reaches
  the ledger or an exported circuit's result with no `disclose()`. The
  Compact compiler refuses these, so they only show up in drafts that
  have not been compiled.
- `guessable-hash` — only a hash or commitment of it gets there, but
  nothing in that hash is both secret and possibly random. A number, a
  Boolean or an enum (an age, an amount, a vote) can then be found by
  hashing every likely value. Circuit inputs hashed this way are listed
  as warnings too. A `Uint<128>` or smaller counts as guessable, so a
  random salt of that type gives a false alarm: use `Bytes<32>` or
  `Field`, as `persistentCommit` and `transientCommit` do.
- `published-salt` — a hash or commitment of a guessable value is public
  and was mixed with a random salt, but the contract publishes every salt
  in it too, in the same circuit or, for witnesses, in any other. The value
  can then be found as if there were no salt. A witness counts as one value
  wherever it is called, so one that returns fresh randomness each time can
  give a false alarm. A value that is itself public is not reported again.
- `caller-can-be-faked` — not a leak. A check depends on `ownPublicKey()`,
  directly, through a helper, a hash or a ledger lookup. The caller chooses
  what it answers and the protocol does not compare it with the signing
  wallet ([Midnight's security guide](https://docs.midnight.network/guides/security-best-practices)),
  so anyone can pass as someone whose key they know. Sending tokens to
  `ownPublicKey()` is fine and is not reported. Neither is a check on a hash
  that also holds a random private value the contract does not publish, an
  `if` that only looks up a ledger entry kept under that key, or anything in
  the constructor.
- `not-followed` — it goes through code the auditor cannot see (such as
  an imported file you have not added) or cannot read. Those witnesses are
  never listed as private.

A warning is not always a mistake: Silent Gavel publishes its winning
price by design, and the auditor reports it. It also puts opened bids on
the ledger encrypted. The auditor cannot tell encryption from a plain
disclosure, so it warns about that too.

## Contracts in several files

Many contracts import a library, such as OpenZeppelin's Compact contracts.
Add those files, or a whole folder, and private values are followed into
them. `import` (with `prefix`, chosen names and `as`), `export { ... }` and
`include` are understood, and a name used in two files is shown with its
module in front, such as `Token.mint`. Only files the contract really
imports are read, and the report lists them.

An import is matched by its path from the importing file. If no file is
there, the only added file with that name is used, so check the list in the
report. If two have that name, neither is read and the import is reported as
missing. An imported file must hold exactly one module, as Compact requires.

A library file can also be audited on its own. It is read as if a contract
exported every circuit it offers, so the inputs that become public are
named. What a library circuit returns is up to the contract that imports it:
a private value handed back is reported as `not-followed`, not as a leak. A
value computed by a library's `pure` circuit is not followed on its own.

From code: `auditContract(source, name, { files: [{ path, source }], path })`.

## Honesty boundary — read this first

This is a **static, heuristic read of the source text**. It does not
compile the contract (no Compact toolchain is involved), does not run
any circuit, and does not prove the absence of leaks: off-chain witness
implementations, side channels, timing and metadata are all outside
what a source-text read can see. The guessing check goes by type only: it
cannot tell that a `Bytes<32>` holds a name or a short password, and it
does not notice a salt that is used twice, that your app hands out, that
another contract publishes, or that a circuit takes as an input and a
different circuit publishes. The "same code" check covers a hash
of one random witness, called with no arguments, mixed only with fixed values,
the contract's own address and ledger fields that no call can change: `sealed`
ones, and ones that only the constructor sets. Fields that are not sealed do
not count when part of the source could not be read, or in a library file,
because other code may change them. Calling anything but `read()` on a field
counts as a change. The check does not notice a field that could change but in
practice never does, an input that callers always repeat, or calls connected
by amounts, timing or a wallet. It cannot tell a person's secret key
from a one-time key that your app makes fresh for each call, so it says "if".
The caller check sees only `ownPublicKey()` in
an `assert`, an `if` or a `? :`. It does not see a subtraction that fails
when the caller's balance is too small, a key that is stored first and
checked later, or any other way to get past a check. A clean report means exactly "none of the checked leak
shapes was found in this source" — never "this dApp is safe". Reports
are labelled with the name you type; no live chain, wallet or network is
involved in any way.

## Slices

**Slice 1 (CLAUDE-AUDIT-1)** — `src/auditor.mjs` is the analyser
(`auditContract(source, name)` → report object; `formatReport(report)`
→ the three-bucket markdown). `src/program.mjs` reads the contract with the files
it imports and works out what each name means (AUDIT-FILES-1).
`src/flow.mjs` parses the circuits and
follows each witness value (AUDIT-FLOW-1) and circuit input
(AUDIT-INPUTS-1) through them, and which hashes can be guessed
(AUDIT-GUESS-1), and which salts are published (AUDIT-SALT-1). It also
finds checks on `ownPublicKey()` (AUDIT-CALLER-1), and reads library files
on their own (AUDIT-LIBRARY-1), and codes that connect one person's calls
(AUDIT-TRAIL-1), including codes mixed with a ledger value that never changes
(AUDIT-TRAIL-2).
`tests/auditor.test.mjs` covers the classification rules on synthetic
fixtures and runs the auditor against twelve of this repo's own contracts,
with the exact warnings expected for each.

**Slice 2 (CLAUDE-AUDIT-2)** — the paste-in web UI: `index.html` +
`auditor.css` + `auditor-ui.js`, a static page with no build step. It
imports the same `src/auditor.mjs` the node tests exercise, so the page
and the tests can never drift apart. Four built-in samples
(`src/samples.mjs`) load with one click: a credential contract that
keeps its secrets private and compiles with Compact 0.36.1, a leaky
draft that gives secrets away five ways (the compiler refuses one of
them and accepts the other four, among them a password passed in as a
circuit input, an age hashed with no salt and a vote sealed with a salt that
is published), a contract that
compiles but leaks through a file it imports, and one that compiles and
leaks nothing but has an owner check anyone can pass.
Everything runs locally in the browser — the page makes no network
requests beyond its own static files, and report items are rendered
with `textContent` only, so pasted source cannot inject markup.
`tests/ui.test.mjs` guards the samples, the exact attribution footer
and the honesty wording; `tests/auditor.browser.mjs` drives the real
page in Chromium (sample flows, empty-paste error, no off-origin
requests).

## Run it

```sh
cd apps/dapp-auditor
npm test                 # analyser + UI guard tests
npm install              # once, for the browser test's Playwright
npm run test:browser     # serves the folder locally, drives Chromium
```

To use the UI, serve this folder with any static file server (for
example `python3 -m http.server` in this directory) and open
`index.html`.

Pattern references: [NightAttest](../nightattest/) and
[NightPass](../nightpass/) (the contracts the guard tests audit),
[Compact pattern outline](../../research/compact-patterns-outline.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
