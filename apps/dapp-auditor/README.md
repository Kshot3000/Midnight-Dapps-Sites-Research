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
- `not-followed` — it goes through code the auditor cannot see (such as
  an imported file) or cannot read. Those witnesses are never listed as
  private.

A warning is not always a mistake: Silent Gavel publishes its winning
price by design, and the auditor reports it. It also puts opened bids on
the ledger encrypted. The auditor cannot tell encryption from a plain
disclosure, so it warns about that too.

## Honesty boundary — read this first

This is a **static, heuristic read of the source text**. It does not
compile the contract (no Compact toolchain is involved), does not run
any circuit, and does not prove the absence of leaks: off-chain witness
implementations, side channels, timing and metadata are all outside
what a source-text read can see. The guessing check goes by type only: it
cannot tell that a `Bytes<32>` holds a name or a short password, and it
does not notice a salt that is published separately or used twice. A clean report means exactly "none of the checked leak
shapes was found in this source" — never "this dApp is safe". Reports
are labelled with the name you type; no live chain, wallet or network is
involved in any way.

## Slices

**Slice 1 (CLAUDE-AUDIT-1)** — `src/auditor.mjs` is the analyser
(`auditContract(source, name)` → report object; `formatReport(report)`
→ the three-bucket markdown). `src/flow.mjs` parses the circuits and
follows each witness value (AUDIT-FLOW-1) and circuit input
(AUDIT-INPUTS-1) through them, and which hashes can be guessed
(AUDIT-GUESS-1).
`tests/auditor.test.mjs` covers the classification rules on synthetic
fixtures and runs the auditor against ten of this repo's own contracts,
with the exact warnings expected for each.

**Slice 2 (CLAUDE-AUDIT-2)** — the paste-in web UI: `index.html` +
`auditor.css` + `auditor-ui.js`, a static page with no build step. It
imports the same `src/auditor.mjs` the node tests exercise, so the page
and the tests can never drift apart. Two built-in samples
(`src/samples.mjs`) load with one click: a credential contract that
keeps its secrets private and compiles with Compact 0.36.1, and a leaky
draft that gives secrets away four ways (the compiler refuses one of
them and accepts the other three, among them a password passed in as a
circuit input and an age hashed with no salt).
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
