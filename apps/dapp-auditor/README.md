# "What Does This dApp See?" — privacy auditor (CLAUDE-AUDIT-1, slice 1)

Backlog idea #7. Paste in a Compact contract's source and get a
plain-English breakdown in the three buckets a user actually cares
about:

- **SHARE** — what becomes public: the contract's ledger fields, plus
  every value a circuit explicitly passes through `disclose()`.
- **PROVE** — what is proven with private inputs: circuits that read
  witnesses and gate on `assert()`s, so a verifier learns the outcome,
  not the inputs.
- **KEEP PRIVATE** — witnesses that never appear inside a `disclose()`
  call and are never written raw to a ledger field.

Plus **warnings** for the two leak shapes a static read can see: a
witness passed bare to `disclose()`, and a ledger write whose statement
mentions a witness with no hash / commitment step in between.

## Honesty boundary — read this first

This is a **static, heuristic read of the source text**. It does not
compile the contract (no Compact toolchain is involved), does not run
any circuit, and does not prove the absence of leaks: off-chain witness
implementations, side channels, timing and metadata are all outside
what a source-text read can see. A clean report means exactly "neither
of the two checked leak shapes was found in this source" — never "this
dApp is safe". Contracts are labelled by the file they came from; no
live chain, wallet or network is involved in any way.

## Slice 1 scope

`src/auditor.mjs` is the analyser (`auditContract(source, name)` →
report object; `formatReport(report)` → the three-bucket markdown).
`tests/auditor.test.mjs` covers the classification rules on synthetic
clean/leaky fixtures and runs the auditor against this repo's own
shipped contracts (NightAttest, NightPass, Silent Gavel) — the
credential-secret witnesses must stay private in all of them. The
paste-in web UI is the follow-up slice (CLAUDE-AUDIT-2), mirroring the
core → UI order of the other apps in this repo.

## Run it

```sh
cd apps/dapp-auditor
npm test
```

Pattern references: [NightAttest](../nightattest/) and
[NightPass](../nightpass/) (the contracts the guard tests audit),
[Compact pattern outline](../../research/compact-patterns-outline.md).

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
